import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../../world/contracts';
import { FORMA_MODEL_PATHS, preloadActFormaModels, useEnhancedGLTF } from '../FormaAssets';
import {
  CC0_MODEL_PATHS,
  InstancedCC0GLB,
  preloadActCC0Models,
  type CC0InstanceTransform,
} from '../NatureAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  buildSculptedTerrainGeometry,
  sampleSculptedTerrainHeight,
  type SculptedTerrainOptions,
} from '../TerrainWater';
import {
  createGalacticDustLaneMaterial,
  createGalaxyPointsMaterial,
  createMilkyWayNebulaMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  createGlareNodeTexture,
  createMistBandTexture,
  createSoftGlowTexture,
  isFloorNear,
  useDispose,
} from './shared';

const LUNAR_TERRAIN_OPTS: SculptedTerrainOptions = {
  shape: 'ring',
  innerRadius: 0.1,
  outerRadius: 78,
  segments: 38,
  radialSegments: 96,
  baseY: -2.25,
  amplitude: 1.55,
  ridgeAmount: 0.28,
  freq: 0.062,
  octaves: 4,
  seed: 14.3,
  flatCenterRadius: 6.5,
  flatCenterFade: 6.5,
  craters: [
    { x: 9.0, z: 16.5, radius: 6.2, depth: 1.12, rimHeight: 0.78 },
    { x: -11.5, z: 22.0, radius: 8.5, depth: 1.42, rimHeight: 0.94 },
    { x: 22.0, z: 24.0, radius: 7.4, depth: 1.22, rimHeight: 0.85 },
    { x: -2.0, z: 32.0, radius: 10.5, depth: 1.65, rimHeight: 1.12 },
    { x: -22.0, z: 8.0, radius: 6.8, depth: 1.05, rimHeight: 0.72 },
    { x: 18.0, z: -6.0, radius: 5.8, depth: 0.92, rimHeight: 0.65 },
    { x: 4.5, z: 11.2, radius: 3.1, depth: 0.52, rimHeight: 0.38 },
    { x: 14.0, z: 11.5, radius: 3.6, depth: 0.58, rimHeight: 0.42 },
    { x: -6.8, z: 13.8, radius: 2.8, depth: 0.44, rimHeight: 0.32 },
    { x: 27.5, z: 12.0, radius: 9.2, depth: 1.48, rimHeight: 0.98 },
  ],
  slopeColorLow: '#A2A6AC',
  slopeColorHigh: '#DDDCD6',
  hollowColor: '#585E66',
  steepColor: '#72767C',
  uvScale: 0.085,
};

/** 13F · 圣埃克苏佩里 · 玫瑰 (Planet B-612 + velvet layered rose in crystal cloche + baobab + smoke wisps + lamplighter asteroid) */
export const Floor13LittlePrinceB612: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const obsModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const obsClone = useMemo(() => obsModel.clone(true), [obsModel]);
  const mistTex = useMemo(() => createMistBandTexture(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);
  const lampGlowTex = useMemo(() => createSoftGlowTexture('#FFF4CC', '#FFA83E'), []);
  const ringsRef = useRef<THREE.Group>(null);
  const b612Ref = useRef<THREE.Group>(null);
  const companionRef = useRef<THREE.Group>(null);
  const dustRef = useRef<THREE.Points>(null);

  const petalGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 0.92, 0.18, Math.PI * 0.65);
    g.scale(0.95, 1.35, 0.55);
    return g;
  }, []);
  const scarfGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.32, 3.06, 0.55),
      new THREE.Vector3(-0.95, 3.22, 0.85),
      new THREE.Vector3(-1.62, 2.98, 0.68),
      new THREE.Vector3(-2.15, 2.66, 0.42),
    ]);
    return new THREE.TubeGeometry(curve, 18, 0.055, 6, false);
  }, []);
  const dustGeo = useMemo(() => {
    const count = 56;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = 2.1 + ((i * 29) % 100) * 0.011;
      const r = 11.4 + ((i * 17) % 100) * 0.075;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = 3.8 + ((i * 41) % 100) * 0.068;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useDispose([petalGeo, scarfGeo, dustGeo]);

  useFrame((state, delta) => {
    if (!isFloorNear(12, 0.85)) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (ringsRef.current) ringsRef.current.rotation.y += dt * 0.025;
    if (b612Ref.current) b612Ref.current.rotation.y = Math.sin(t * 0.18) * 0.14 + 0.35;
    if (companionRef.current) companionRef.current.position.y = Math.sin(t * 0.55) * 0.14;
    if (dustRef.current) {
      dustRef.current.position.y = Math.sin(t * 0.45) * 0.18;
      dustRef.current.rotation.y = Math.sin(t * 0.15) * 0.015;
    }
  });

  // Hero B-612 dead-center in open sky vista above credenza (2.64 rad + lamplighter companion 2.26 rad)
  const b612A = 2.64;
  return (
    <CulledFloor floorIdx={12}>
      <group ref={ringsRef} position={[0, 4.6, 0]}>
        <mesh rotation={[0.48, 0.25, 0.34]}>
          <torusGeometry args={[15.8, 0.016, 8, 96]} />
          <meshBasicMaterial color="#F2D492" transparent opacity={0.14} />
        </mesh>
        <mesh rotation={[0.72, -0.45, -0.22]}>
          <torusGeometry args={[18.2, 0.012, 8, 96]} />
          <meshBasicMaterial color="#D8C294" transparent opacity={0.11} />
        </mesh>
        {[2.1, 2.48, 2.86, 3.35].map((sa, idx) => (
          <sprite key={`st-${idx}`} position={[Math.cos(sa) * 15.8, Math.sin(idx * 1.4) * 1.2, Math.sin(sa) * 15.8]} scale={[0.38, 0.38, 1]}>
            <spriteMaterial map={starTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.36} />
          </sprite>
        ))}
      </group>

      {/* Hero Asteroid B-612 with 3 wispy volcanoes, baobab shoot, scarf & layered velvet Rose inside crystal cloche */}
      <group ref={b612Ref} position={[Math.cos(b612A) * 15.2, 4.35, Math.sin(b612A) * 15.2]} scale={0.96}>
        <mesh receiveShadow>
          <sphereGeometry args={[3.2, 36, 28]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#C9A878" roughness={0.94} />
        </mesh>
        {/* Warm-rimmed miniature craters across B-612's sunlit crust */}
        {[
          { pos: [-1.15, 1.95, 2.28] as [number, number, number], rot: [0.68, -0.45, 0.2] as [number, number, number], r: 0.42 },
          { pos: [1.55, 1.65, 2.25] as [number, number, number], rot: [0.78, 0.6, -0.2] as [number, number, number], r: 0.34 },
          { pos: [-0.25, 2.55, 1.92] as [number, number, number], rot: [0.58, -0.1, 0.1] as [number, number, number], r: 0.28 },
        ].map((cr, ci) => (
          <group key={`cr-${ci}`} position={cr.pos} rotation={cr.rot}>
            <mesh>
              <torusGeometry args={[cr.r, 0.065, 8, 20]} />
              <meshStandardMaterial color="#DFBE8B" roughness={0.92} />
            </mesh>
            <mesh position={[0, 0, -0.02]}>
              <circleGeometry args={[cr.r * 0.88, 16]} />
              <meshStandardMaterial color="#8A6A46" roughness={0.96} />
            </mesh>
          </group>
        ))}
        <mesh geometry={scarfGeo}>
          <meshStandardMaterial color="#F4C44E" emissive="#B87A18" emissiveIntensity={0.22} roughness={0.82} />
        </mesh>
        <group position={[1.4, 2.72, 0.65]} rotation={[0.22, 0, -0.35]}>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.04, 0.08, 0.52, 8]} />
            <meshStandardMaterial color="#6B543A" roughness={0.92} />
          </mesh>
          <mesh position={[0.1, 0.52, 0]} rotation={[0, 0, -0.6]}>
            <sphereGeometry args={[0.13, 8, 6]} />
            <meshStandardMaterial color="#4A8A48" roughness={0.82} />
          </mesh>
          <mesh position={[-0.08, 0.48, 0.06]} rotation={[0, 0, 0.65]}>
            <sphereGeometry args={[0.11, 8, 6]} />
            <meshStandardMaterial color="#589C50" roughness={0.82} />
          </mesh>
        </group>
        {[
          { pos: [-1.7, 2.4, 0.8] as [number, number, number], rot: [0.35, 0.1, 0.58] as [number, number, number], s: 0.72 },
          { pos: [1.5, 2.3, -1.1] as [number, number, number], rot: [-0.38, 0, -0.52] as [number, number, number], s: 0.65 },
          { pos: [0.9, 2.6, 1.4] as [number, number, number], rot: [0.46, 0, -0.32] as [number, number, number], s: 0.54 },
        ].map((v, i) => (
          <group key={i} position={v.pos} rotation={v.rot}>
            <mesh>
              <coneGeometry args={[0.72 * v.s, 1.15 * v.s, 14]} />
              <meshStandardMaterial color="#8A6C4C" roughness={0.92} />
            </mesh>
            <sprite position={[0, 0.88 * v.s, 0]} scale={[1.35 * v.s, 0.85 * v.s, 1]}>
              <spriteMaterial map={mistTex} color="#D8CFC4" transparent opacity={0.42} depthWrite={false} />
            </sprite>
          </group>
        ))}

        {/* Layered Velvet Crimson Rose inside crystal bell jar */}
        <group position={[0, 3.18, 0]}>
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.045, 0.055, 1.15, 8]} />
            <meshStandardMaterial color="#2D7844" roughness={0.78} />
          </mesh>
          <mesh position={[0.24, 0.42, 0]} rotation={[0, 0, -0.7]} scale={[1.2, 0.42, 0.7]}>
            <sphereGeometry args={[0.18, 10, 8]} />
            <meshStandardMaterial color="#348A4E" roughness={0.74} />
          </mesh>
          <mesh position={[-0.22, 0.6, 0.08]} rotation={[0, 0.2, 0.75]} scale={[1.2, 0.42, 0.7]}>
            <sphereGeometry args={[0.15, 10, 8]} />
            <meshStandardMaterial color="#348A4E" roughness={0.74} />
          </mesh>
          <mesh position={[0, 1.24, 0]}>
            <coneGeometry args={[0.14, 0.34, 12]} />
            <meshStandardMaterial color="#B81630" emissive="#780C20" emissiveIntensity={0.45} roughness={0.48} />
          </mesh>
          {[0, 1, 2, 3].map((p) => {
            const pa = (p / 4) * Math.PI * 2 + 0.3;
            return (
              <mesh
                key={`pi-${p}`}
                geometry={petalGeo}
                position={[Math.cos(pa) * 0.14, 1.18, Math.sin(pa) * 0.14]}
                rotation={[0.35, -pa + Math.PI * 0.5, 0]}
                scale={0.72}
              >
                <meshStandardMaterial color="#D41C3C" emissive="#881026" emissiveIntensity={0.4} roughness={0.48} side={THREE.DoubleSide} />
              </mesh>
            );
          })}
          {[0, 1, 2, 3, 4, 5].map((p) => {
            const pa = (p / 6) * Math.PI * 2;
            return (
              <mesh
                key={`po-${p}`}
                geometry={petalGeo}
                position={[Math.cos(pa) * 0.24, 1.14, Math.sin(pa) * 0.24]}
                rotation={[0.68, -pa + Math.PI * 0.5, 0]}
                scale={0.96}
              >
                <meshStandardMaterial color="#E62C4A" emissive="#901228" emissiveIntensity={0.36} roughness={0.46} side={THREE.DoubleSide} />
              </mesh>
            );
          })}
          <mesh position={[0.18, 1.16, 0.3]}>
            <sphereGeometry args={[0.048, 12, 10]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#E0F4FF" emissiveIntensity={0.45} roughness={0.04} metalness={0.18} />
          </mesh>
          <sprite position={[0.18, 1.18, 0.36]} scale={[0.38, 0.38, 1]}>
            <spriteMaterial map={starTex} color="#FFFFFF" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.9} />
          </sprite>
          <sprite position={[0.14, 1.42, 0.12]} scale={[0.42, 0.42, 1]}>
            <spriteMaterial map={starTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.8} />
          </sprite>
          <sprite position={[-0.28, 1.0, 0.22]} scale={[0.28, 0.28, 1]}>
            <spriteMaterial map={starTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.62} />
          </sprite>
          <mesh position={[0, 0.88, 0]}>
            <cylinderGeometry args={[0.88, 0.96, 1.75, 32, 1, true]} />
            <meshPhysicalMaterial
              color="#EAF7FF"
              transparent
              opacity={0.22}
              roughness={0.04}
              metalness={0.05}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              reflectivity={0.95}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 1.75, 0]}>
            <sphereGeometry args={[0.88, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshPhysicalMaterial
              color="#EAF7FF"
              transparent
              opacity={0.26}
              roughness={0.04}
              metalness={0.05}
              clearcoat={1.0}
              clearcoatRoughness={0.04}
              reflectivity={0.95}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 2.66, 0]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.05} metalness={0.3} />
          </mesh>
          <pointLight position={[0, 1.35, 0]} intensity={2.4} distance={9} color="#FF96A6" />
        </group>
      </group>

      {/* Companion Lamplighter mini-asteroid pulled cleanly into left-center vista with crater relief & rim */}
      <group ref={companionRef}>
        <group position={[Math.cos(2.26) * 14.4, 5.1, Math.sin(2.26) * 14.4]}>
          <mesh>
            <sphereGeometry args={[1.18, 24, 18]} />
            <meshStandardMaterial
              map={pbr.lunarAlbedo}
              normalMap={pbr.basaltNormal}
              normalScale={new THREE.Vector2(0.65, 0.65)}
              color="#B8A99A"
              emissive="#262030"
              emissiveIntensity={0.22}
              roughness={0.92}
            />
          </mesh>
          <mesh position={[0, 1.65, 0]}>
            <cylinderGeometry args={[0.042, 0.06, 1.25, 8]} />
            <meshStandardMaterial color="#2D2824" metalness={0.75} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.38, 0]}>
            <sphereGeometry args={[0.2, 12, 10]} />
            <meshStandardMaterial color="#FFE29E" emissive="#FFB042" emissiveIntensity={1.65} />
          </mesh>
          <sprite position={[0, 2.38, 0]} scale={[0.96, 0.96, 1]}>
            <spriteMaterial map={lampGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.28} />
          </sprite>
        </group>
      </group>

      <group position={[Math.cos(4.75) * 19.2, -1.2, Math.sin(4.75) * 19.2]} rotation={[0, -4.75 + Math.PI * 0.5, 0]}>
        <mesh position={[0, 1.8, 0]} receiveShadow>
          <cylinderGeometry args={[2.8, 3.6, 3.8, 24]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#D8CEBA" roughness={0.92} />
        </mesh>
        <group position={[0, 3.7, 0]} scale={1.35}>
          <primitive object={obsClone} />
        </group>
      </group>
      <points ref={dustRef} geometry={dustGeo} frustumCulled={false}>
        <pointsMaterial map={starTex} color="#FFE9B2" size={0.32} transparent opacity={0.68} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** Layered animated polar solar corona plasma billboard shader (rendered on a camera-facing PlaneGeometry, zero sprite UV distortion!) */
function createLayeredPlasmaCoronaMaterial(
  coreHex: string,
  midHex: string,
  outerHex: string,
  speed: number,
  seed: number,
  opacity = 0.72,
  streamerAmp = 0.42
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(coreHex) },
      uMid: { value: new THREE.Color(midHex) },
      uOuter: { value: new THREE.Color(outerHex) },
      uSpeed: { value: speed },
      uSeed: { value: seed },
      uOpacity: { value: opacity },
      uStreamerAmp: { value: streamerAmp },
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
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uOuter;
      uniform float uSpeed;
      uniform float uSeed;
      uniform float uOpacity;
      uniform float uStreamerAmp;
      varying vec2 vUv;

      float cHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float cNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x),
          mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float cFbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 4; i++) {
          v += a * cNoise(p);
          p *= 2.06;
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        vec2 dir = normalize(p + vec2(1e-5));

        // Seamless periodic angular domain (zero seam at atan ±PI!)
        float t = uTime * uSpeed + uSeed;
        float n1 = cFbm(dir * 3.8 + vec2(r * 2.4 - t * 0.55, uSeed));
        float n2 = cFbm(dir * 7.6 - vec2(r * 3.8 - t * 0.85, -uSeed * 1.3));
        float rays = pow(clamp(0.45 + 0.55 * sin(ang * 5.0 + n1 * 4.2 + uSeed), 0.0, 1.0), 2.2) * 0.55
                   + pow(clamp(0.45 + 0.55 * cos(ang * 9.0 - n2 * 3.6 - uSeed), 0.0, 1.0), 3.0) * 0.45;
        float streamers = mix(1.0, 0.62 + rays * 0.92 + (n1 - 0.45) * 0.55, uStreamerAmp);

        // Hot chromosphere rim + sweeping soft outer corona + prominence arcs near limb
        float innerGlow = exp(-pow(max(r - 0.16, 0.0) * 4.2, 1.55)) * 0.92;
        float outerVeil = exp(-r * r * 3.2) * streamers * 0.68;
        float prominence = exp(-pow((r - 0.34 - (n2 - 0.5) * 0.08) * 14.0, 2.0)) * smoothstep(0.48, 0.82, n1) * 0.58;
        float edgeFade = (1.0 - smoothstep(0.62, 0.99, r)) * (1.0 - smoothstep(0.88, 1.0, r));

        float intensity = clamp((innerGlow + outerVeil + prominence) * edgeFade, 0.0, 1.2);
        vec3 col = mix(uOuter, uMid, smoothstep(0.86, 0.34, r));
        col = mix(col, uCore, clamp(smoothstep(0.46, 0.18, r) + prominence * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(col * (0.95 + intensity * 0.35), clamp(intensity * uOpacity, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
}

/** Feathered volumetric plasma wake shader for the 16F Droplet probe & 14F Verne exhaust plume */
function createDropletPlasmaWakeMaterial(
  coreHex = '#F2FCFF',
  midHex = '#68CCFF',
  outerHex = '#1A62C8',
  opacity = 0.68
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(coreHex) },
      uMid: { value: new THREE.Color(midHex) },
      uOuter: { value: new THREE.Color(outerHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uMid;
      uniform vec3 uOuter;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      float wHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
          mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // vUv.y = 1.0 at nozzle throat, 0.0 at trailing far tip
        float ax = 1.0 - vUv.y;
        float ndv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        // Aggressive Fresnel edge feathering completely erases hard cone silhouettes!
        float edgeSoft = pow(clamp(ndv, 0.0, 1.0), 2.85);
        float streak1 = wNoise(vec2(vUv.x * 12.0, ax * 5.2 - uTime * 3.8));
        float streak2 = wNoise(vec2(vUv.x * 24.0 + 3.1, ax * 9.5 - uTime * 5.6));
        float plasma = 0.62 + 0.38 * (streak1 * 0.65 + streak2 * 0.35);
        // Smooth nose ramp + long exponential trailing fade
        float axialFade = smoothstep(0.0, 0.14, ax) * pow(max(0.0, 1.0 - ax), 1.65);
        vec3 col = mix(uOuter, uMid, smoothstep(0.85, 0.22, ax));
        col = mix(col, uCore, clamp(pow(max(0.0, 1.0 - ax), 2.6) * edgeSoft * 1.3, 0.0, 1.0));
        float alpha = edgeSoft * axialFade * plasma * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** 14F · 凡尔纳 · 飞向月球 (Lunar Mare + Apollo-8 Earthrise + riveted brass Columbiad projectile + basalt/iron observatory & dish) */
export const Floor14VerneLunar: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const observatoryModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const verneRocketModel = useEnhancedGLTF(FORMA_MODEL_PATHS.verneRocket14f);
  useEffect(() => {
    preloadActFormaModels(4);
    preloadActCC0Models(4);
  }, []);
  const { rocketClone, rocketCustomMats } = useMemo(() => {
    const clone = verneRocketModel.clone(true);
    const created: THREE.Material[] = [];
    const copperHullMat = new THREE.MeshStandardMaterial({
      color: '#D89256',
      emissive: '#422410',
      emissiveIntensity: 0.28,
      normalMap: pbr.metalWearNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: pbr.metalWearRoughness,
      roughness: 0.26,
      metalness: 0.88,
      envMapIntensity: 1.45,
    });
    created.push(copperHullMat);
    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      const mat = obj.material as THREE.MeshStandardMaterial;
      if (mat && (mat.name || '').toLowerCase().includes('iron_hull')) {
        obj.material = copperHullMat;
      }
    });
    return { rocketClone: clone, rocketCustomMats: created };
  }, [verneRocketModel, pbr]);
  const earthGlowTex = useMemo(() => createSoftGlowTexture('#CFE8FF', '#4FA0F0'), []);
  const starDotTex = useMemo(() => createSoftGlowTexture('#FFFFFF', '#B8D4F8'), []);
  const plumeGlowTex = useMemo(() => createSoftGlowTexture('#FFF6CC', '#FF9838'), []);
  const rockShadowTex = useMemo(() => createSoftGlowTexture('#0A0D12', '#0A0D12'), []);
  const basaltNormalScale = useMemo(() => new THREE.Vector2(0.95, 0.95), []);
  const rockShadowsRef = useRef<THREE.InstancedMesh>(null);
  const earthRef = useRef<THREE.Mesh>(null);
  const earthCloudRef = useRef<THREE.Mesh>(null);
  const projRef = useRef<THREE.Group>(null);
  const dishHeadRef = useRef<THREE.Group>(null);
  const dustRef = useRef<THREE.Points>(null);

  const { moonRock01Transforms, moonRock03Transforms, allShadowTransforms } = useMemo(() => {
    const r01: CC0InstanceTransform[] = [];
    const r03: CC0InstanceTransform[] = [];
    const shadows: Array<{ x: number; y: number; z: number; s: number }> = [];

    // 10 hero Poly Haven moon_rock_01 photogrammetry boulders across mare & foreground crater rims
    for (let i = 0; i < 10; i++) {
      const a = 1.65 + (i / 10) * 2.15 + (i % 2) * 0.18 + (i > 6 ? 1.5 : 0);
      const r = 10.8 + (i % 4) * 3.4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleSculptedTerrainHeight(LUNAR_TERRAIN_OPTS, x, z);
      const h = 0.56 + (i % 4) * 0.19;
      r01.push({
        position: [x, y - h * 0.18, z],
        height: h,
        scaleXZ: 1.05 + (i % 3) * 0.12,
        rotationY: a * 2.3 + i * 1.1,
        tiltX: ((i % 3) - 1) * 0.08,
        tiltZ: (((i + 1) % 3) - 1) * 0.08,
      });
      shadows.push({ x, y: y + 0.04, z, s: h * 2.35 });
    }

    // 18 scattered Poly Haven moon_rock_03 photogrammetry regolith cobbles
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.09;
      const r = 10.2 + (i % 5) * 2.9;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleSculptedTerrainHeight(LUNAR_TERRAIN_OPTS, x, z);
      const h = 0.30 + (i % 4) * 0.12;
      r03.push({
        position: [x, y - h * 0.16, z],
        height: h,
        scaleXZ: 1.0 + (i % 2) * 0.18,
        rotationY: a * 3.1 + i * 0.7,
        tiltX: ((i % 3) - 1) * 0.1,
      });
      shadows.push({ x, y: y + 0.04, z, s: h * 2.15 });
    }

    return { moonRock01Transforms: r01, moonRock03Transforms: r03, allShadowTransforms: shadows };
  }, []);
  const rockShadowCount = allShadowTransforms.length;

  // Replace pale limestone/alabaster on the cloned observatory upper drum with weathered lunar stone masonry & cast-iron PBR
  const { obsLunarClone, obsCustomMats } = useMemo(() => {
    const clone = observatoryModel.clone(true);
    const created: THREE.Material[] = [];
    const drumBasaltMat = new THREE.MeshStandardMaterial({
      map: pbr.basaltAlbedo,
      normalMap: pbr.concreteWallNormal,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: pbr.concreteWallRoughness,
      color: '#9BA5B6',
      emissive: '#28364C',
      emissiveIntensity: 0.44,
      roughness: 0.82,
      metalness: 0.18,
      envMapIntensity: 0.82,
    });
    const deckIronMat = new THREE.MeshStandardMaterial({
      map: pbr.basaltAlbedo,
      normalMap: pbr.concreteWallNormal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: pbr.concreteWallRoughness,
      color: '#6A7586',
      emissive: '#1E2A3C',
      emissiveIntensity: 0.36,
      roughness: 0.70,
      metalness: 0.48,
      envMapIntensity: 0.78,
    });
    const trimBrassMat = new THREE.MeshStandardMaterial({
      color: BRUSHED_BRASS_HEX,
      normalMap: pbr.brassNormal,
      roughnessMap: pbr.brassRoughness,
      roughness: 0.30,
      metalness: 0.90,
      envMapIntensity: 1.05,
    });
    created.push(drumBasaltMat, deckIronMat, trimBrassMat);

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      // Distant observatory does not need to cast into the stair shadow box (helps 14F stay >= 60 FPS)
      obj.castShadow = false;
      obj.receiveShadow = false;
      const nName = (obj.name || '').toLowerCase();
      if (nName.includes('parapet') || nName.includes('meridian_plinth')) {
        obj.material = drumBasaltMat;
      } else if (nName.includes('terrace_deck')) {
        obj.material = deckIronMat;
      } else if (nName.includes('brass') || nName.includes('telescope_brass')) {
        obj.material = trimBrassMat;
      }
    });
    return { obsLunarClone: clone, obsCustomMats: created };
  }, [observatoryModel, pbr]);

  const {
    lunarTerrainGeo,
    dishGeo,
    columbiadHullGeo,
    trajGeo,
    dustGeo,
    atmoMat,
    brassRimMat,
    exhaustWakeMat,
  } = useMemo(() => {
    const tGeo = buildSculptedTerrainGeometry(LUNAR_TERRAIN_OPTS);

    const dishPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      dishPts.push(new THREE.Vector2(u * 2.6, u * u * 1.15));
    }

    // Authentic ogive-nosed Victorian Columbiad bullet shell
    const hullPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const y = (t - 0.5) * 4.8;
      let r: number;
      if (t < 0.06) {
        r = 0.92 + (t / 0.06) * 0.2;
      } else if (t < 0.54) {
        r = 1.12 - (t - 0.06) * 0.14;
      } else {
        const u = (t - 0.54) / 0.46;
        r = Math.max(0.008, 1.05 * Math.pow(1 - u * u, 0.62));
      }
      hullPts.push(new THREE.Vector2(r, y));
    }
    const hull = new THREE.LatheGeometry(hullPts, 24);

    // Subtle brass dashed launch-trajectory curve sweeping from observatory cannon past rocket toward Earthrise limb
    const startPt = new THREE.Vector3(Math.cos(2.14) * 18.2, 4.9, Math.sin(2.14) * 18.2);
    const midPt = new THREE.Vector3(Math.cos(2.36) * 14.8, 7.6, Math.sin(2.36) * 14.8);
    const endPt = new THREE.Vector3(Math.cos(2.74) * 34.5, 11.4, Math.sin(2.74) * 34.5);
    const curve = new THREE.QuadraticBezierCurve3(startPt, midPt, endPt);
    const ptsArr = curve.getPoints(44);
    const trGeo = new THREE.BufferGeometry().setFromPoints(ptsArr);
    const lineDists = new Float32Array(ptsArr.length);
    for (let i = 1; i < ptsArr.length; i++) {
      lineDists[i] = lineDists[i - 1] + ptsArr[i].distanceTo(ptsArr[i - 1]);
    }
    trGeo.setAttribute('lineDistance', new THREE.BufferAttribute(lineDists, 1));

    // Dense fine multi-scale starfield framing Earthrise & Verne rocket
    const dCount = 260;
    const dPos = new Float32Array(dCount * 3);
    for (let i = 0; i < dCount; i++) {
      const a = 1.65 + ((i * 37.3) % 100) * 0.022;
      const r = 14.0 + ((i * 19.7) % 100) * 0.32;
      const y = 1.2 + ((i * 29.1) % 100) * 0.145;
      dPos[i * 3] = Math.cos(a) * r;
      dPos[i * 3 + 1] = y;
      dPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));

    const atmosphere = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#74CAFF') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float rim = 1.0 - max(0.0, dot(normalize(vNormalView), normalize(vViewPos)));
          float glow = pow(rim, 2.75) * 0.88;
          gl_FragColor = vec4(uColor, glow);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });

    const bMat = new THREE.MeshStandardMaterial({
      color: BRUSHED_BRASS_HEX,
      normalMap: pbr.brassNormal,
      roughnessMap: pbr.brassRoughness,
      roughness: 0.28,
      metalness: 0.9,
      envMapIntensity: 1.15,
    });

    const plumeWake = createDropletPlasmaWakeMaterial('#FFF8DE', '#FFA644', '#C84418', 0.72);

    return {
      lunarTerrainGeo: tGeo,
      dishGeo: new THREE.LatheGeometry(dishPts, 22),
      columbiadHullGeo: hull,
      trajGeo: trGeo,
      dustGeo: dGeo,
      atmoMat: atmosphere,
      brassRimMat: bMat,
      exhaustWakeMat: plumeWake,
    };
  }, [pbr]);

  useDispose([
    lunarTerrainGeo,
    dishGeo,
    columbiadHullGeo,
    trajGeo,
    dustGeo,
    atmoMat,
    brassRimMat,
    exhaustWakeMat,
    ...obsCustomMats,
    ...rocketCustomMats,
  ]);

  useEffect(() => {
    if (!rockShadowsRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < allShadowTransforms.length; i++) {
      const sh = allShadowTransforms[i];
      dummy.position.set(sh.x, sh.y, sh.z);
      dummy.rotation.set(-Math.PI * 0.5, 0, 0);
      dummy.scale.set(sh.s, sh.s * 0.9, 1);
      dummy.updateMatrix();
      rockShadowsRef.current.setMatrixAt(i, dummy.matrix);
    }
    rockShadowsRef.current.instanceMatrix.needsUpdate = true;
  }, [allShadowTransforms]);

  useFrame((state, delta) => {
    if (!isFloorNear(13, 0.85)) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    exhaustWakeMat.uniforms.uTime.value = t;
    if (earthRef.current) earthRef.current.rotation.y += dt * 0.035;
    if (earthCloudRef.current) earthCloudRef.current.rotation.y += dt * 0.048;
    if (projRef.current) {
      projRef.current.position.y = 8.15 + Math.sin(t * 0.65) * 0.15;
      projRef.current.rotation.z = -0.58 + Math.sin(t * 0.42) * 0.02;
    }
    if (dishHeadRef.current) {
      dishHeadRef.current.rotation.y = -0.45 + Math.sin(t * 0.28) * 0.22;
    }
    if (dustRef.current) {
      dustRef.current.rotation.y = t * 0.008;
    }
  });

  // Balanced composition: rocket silhouette reads clearly against deep space beside the glowing Earth limb
  const projA = 2.34;
  const earthA = 2.74;
  const obsA = 2.20;
  const obsX = Math.cos(obsA) * 22.0;
  const obsZ = Math.sin(obsA) * 22.0;
  const obsY = sampleSculptedTerrainHeight(LUNAR_TERRAIN_OPTS, obsX, obsZ);

  const dishA = 3.68;
  const dishX = Math.cos(dishA) * 24.5;
  const dishZ = Math.sin(dishA) * 24.5;
  const dishY = sampleSculptedTerrainHeight(LUNAR_TERRAIN_OPTS, dishX, dishZ);

  return (
    <CulledFloor floorIdx={13}>
      <mesh geometry={lunarTerrainGeo} position={[0, -0.75, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.lunarGravelAlbedo}
          normalMap={pbr.lunarGravelNormal}
          normalScale={basaltNormalScale}
          roughnessMap={pbr.lunarGravelRoughness}
          vertexColors
          color="#C8C6C2"
          roughness={0.96}
        />
      </mesh>
      {/* Real Poly Haven photogrammetry moon_rock_01 & moon_rock_03 grounded across lunar craters */}
      <group position={[0, -0.75, 0]}>
        <InstancedCC0GLB
          url={CC0_MODEL_PATHS.moon_rock_01}
          transforms={moonRock01Transforms}
          normalizeHeight={1.0}
          materialOptions={{ tintColor: '#C4C2BC', roughnessMin: 0.90, envMapIntensity: 0.65 }}
          castShadow={false}
          receiveShadow
        />
        <InstancedCC0GLB
          url={CC0_MODEL_PATHS.moon_rock_03}
          transforms={moonRock03Transforms}
          normalizeHeight={1.0}
          materialOptions={{ tintColor: '#BAB9B4', roughnessMin: 0.92, envMapIntensity: 0.60 }}
          castShadow={false}
          receiveShadow
        />
      </group>
      {/* Grounded contact shadow patches underneath scattered lunar rocks */}
      <instancedMesh ref={rockShadowsRef} args={[undefined, undefined, rockShadowCount]} position={[0, -0.75, 0]} frustumCulled={false}>
        <planeGeometry args={[1.45, 1.45]} />
        <meshBasicMaterial map={rockShadowTex} color="#06080C" transparent opacity={0.62} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </instancedMesh>

      {/* Subtle golden brass launch-trajectory arc streaking toward Earthrise */}
      <lineSegments geometry={trajGeo}>
        <lineDashedMaterial color="#F2CC7C" dashSize={0.55} gapSize={0.45} transparent opacity={0.48} />
      </lineSegments>

      {/* Verne's Hero Watertight Forma 14f_verne_rocket.glb lifted cleanly so nozzle & plume clear the bookcase rail */}
      <group
        ref={projRef}
        position={[Math.cos(projA) * 14.3, 8.15, Math.sin(projA) * 14.3]}
        rotation={[0.20, -projA + Math.PI * 0.44, -0.58]}
        scale={0.94}
      >
        <primitive object={rocketClone} scale={0.56} position={[0, -2.95, 0]} />
        {/* Feathered warm volumetric launch plume aligned precisely to nozzle bottom (y = -2.83) */}
        <mesh position={[0, -4.45, 0]} rotation={[Math.PI, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.86, 3.4, 18, 1, true]} />
          <primitive object={exhaustWakeMat} attach="material" />
        </mesh>
        <sprite position={[0, -2.90, 0]} scale={[2.7, 2.7, 1]}>
          <spriteMaterial map={plumeGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.58} />
        </sprite>
      </group>

      {/* Domed Victorian-Lunar Observatory: weathered lunar stone masonry / cast-iron / brass trim PBR matching lower pedestal */}
      <group position={[obsX, obsY - 0.55, obsZ]} rotation={[0, -obsA + Math.PI * 0.65, 0]}>
        <mesh position={[0, 3.1, 0]} receiveShadow>
          <cylinderGeometry args={[2.38, 3.28, 6.4, 24]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.concreteWallNormal} normalScale={basaltNormalScale} roughnessMap={pbr.concreteWallRoughness} color="#7A8494" emissive="#202C3E" emissiveIntensity={0.34} roughness={0.86} metalness={0.18} />
        </mesh>
        {/* Stepped cast-iron collar & brass rivet trim ring sealing pedestal-to-terrace seam cleanly */}
        <mesh position={[0, 6.26, 0]}>
          <cylinderGeometry args={[2.76, 2.46, 0.34, 24]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#586272" emissive="#182230" emissiveIntensity={0.28} roughness={0.72} metalness={0.44} />
        </mesh>
        <mesh position={[0, 6.42, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[2.80, 0.06, 8, 32]} />
          <primitive object={brassRimMat} attach="material" />
        </mesh>
        {/* Upper brass drum belt ring accenting weathered basalt parapet */}
        <mesh position={[0, 7.18, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[2.84, 0.055, 8, 32]} />
          <primitive object={brassRimMat} attach="material" />
        </mesh>
        <mesh position={[0, 4.1, 2.66]}>
          <boxGeometry args={[0.55, 0.95, 0.1]} />
          <meshStandardMaterial color="#FFE6A8" emissive="#FFA83E" emissiveIntensity={1.35} />
        </mesh>
        {/* terrace_deck local min.y is 0.24 * 1.55 = 0.372 -> placed at y=5.93 seats flush onto pedestal top y=6.30 */}
        <group position={[0, 5.93, 0]} scale={1.55}>
          <primitive object={obsLunarClone} />
        </group>
      </group>

      {/* Sweeping brass radio telescope dish peeking beneath right stairs */}
      <group position={[dishX, dishY - 0.85, dishZ]} rotation={[0, -dishA + 0.5, 0]}>
        <mesh position={[0, 2.9, 0]}>
          <cylinderGeometry args={[0.98, 1.48, 6.0, 18]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#686E78" roughness={0.92} metalness={0.18} />
        </mesh>
        <group ref={dishHeadRef} position={[0, 6.55, 0]} rotation={[0.62, -0.45, 0]}>
          <mesh geometry={dishGeo}>
            <meshStandardMaterial map={pbr.lunarAlbedo} color="#C6C2B8" roughness={0.62} metalness={0.38} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.6, 0.055, 8, 36]} />
            <primitive object={brassRimMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Hero Apollo-8 Earthrise framed clearly to the upper-right of the Columbiad rocket */}
      <group position={[Math.cos(earthA) * 40, 11.9, Math.sin(earthA) * 40]}>
        <sprite scale={[18.5, 18.5, 1]}>
          <spriteMaterial map={earthGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.24} />
        </sprite>
        <mesh ref={earthRef} rotation={[0.25, 2.0, -0.22]}>
          <sphereGeometry args={[5.0, 32, 24]} />
          <meshStandardMaterial map={pbr.earthAlbedo} roughness={0.78} metalness={0.04} />
        </mesh>
        <mesh ref={earthCloudRef} rotation={[0.25, 1.2, -0.18]}>
          <sphereGeometry args={[5.12, 28, 20]} />
          <meshStandardMaterial color="#F4F8FF" transparent opacity={0.20} roughness={0.96} depthWrite={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[5.36, 28, 20]} />
          <primitive object={atmoMat} attach="material" />
        </mesh>
      </group>

      <points ref={dustRef} geometry={dustGeo} frustumCulled={false}>
        <pointsMaterial map={starDotTex} color="#E6F0FF" size={0.28} transparent opacity={0.72} sizeAttenuation depthWrite={false} />
      </points>
    </CulledFloor>
  );
};

/** 15F · 阿西莫夫 · 银河基地 (Foundation Prime Radiant + Trantor orbital rings + Saturn) */
export const Floor15AsimovFoundation: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const solarMat = useMemo(() => createSolarPhotosphereMaterial(), []);
  const coronaMat = useMemo(() => createSolarCoronaMaterial(), []);
  const nodeStarTex = useMemo(() => createGlareNodeTexture(), []);
  const sharedBrassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: BRUSHED_BRASS_HEX,
        normalMap: pbr.metalWearNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: pbr.metalWearRoughness,
        roughness: 0.30,
        metalness: 0.88,
      }),
    [pbr]
  );

  const radiantEdgesGeo = useMemo(() => {
    const tmp = new THREE.IcosahedronGeometry(1.65, 1);
    const edges = new THREE.EdgesGeometry(tmp);
    tmp.dispose();
    return edges;
  }, []);
  const saturnRingGeo = useMemo(() => {
    const innerR = 5.6;
    const outerR = 12.2;
    const geo = new THREE.RingGeometry(innerR, outerR, 72, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const texInner = 108 / 512;
    const texOuter = 252 / 512;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const r = Math.hypot(x, y);
      const t = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));
      const texR = texInner + t * (texOuter - texInner);
      const invR = r > 1e-5 ? 1 / r : 0;
      uv.setXY(i, 0.5 + x * invR * texR, 0.5 + y * invR * texR);
    }
    uv.needsUpdate = true;
    return geo;
  }, []);

  const armillaryRef = useRef<THREE.Group>(null);
  const saturnGroupRef = useRef<THREE.Group>(null);
  const coronaRef = useRef<THREE.Mesh>(null);
  const radiantRef = useRef<THREE.Group>(null);
  const innerArmRef = useRef<THREE.Group>(null);
  const outerArmRef = useRef<THREE.Group>(null);

  useEffect(() => {
    return () => {
      solarMat.dispose();
      coronaMat.dispose();
      sharedBrassMat.dispose();
      radiantEdgesGeo.dispose();
      saturnRingGeo.dispose();
    };
  }, [solarMat, coronaMat, sharedBrassMat, radiantEdgesGeo, saturnRingGeo]);

  useFrame((state, delta) => {
    if (Math.abs(14 - pilgrimTelemetry.progressFloors) > 0.85) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    solarMat.uniforms.uTime.value = t;
    if (armillaryRef.current) armillaryRef.current.rotation.y += dt * 0.08;
    if (saturnGroupRef.current) saturnGroupRef.current.rotation.y += dt * 0.08;
    if (coronaRef.current) coronaRef.current.lookAt(state.camera.position);
    if (radiantRef.current) {
      radiantRef.current.rotation.y += dt * 0.25;
      radiantRef.current.rotation.x += dt * 0.14;
    }
    if (innerArmRef.current) innerArmRef.current.rotation.y = t * 0.24 + 2.55;
    if (outerArmRef.current) outerArmRef.current.rotation.y = -t * 0.16 + 0.35;
  });

  const satA = 3.06;
  const radA = 2.62;
  return (
    <CulledFloor floorIdx={14}>
      {/* Central Trantor Imperial Sun + Brass Orrery */}
      <group position={[0, 2.75, 0]}>
        <mesh>
          <sphereGeometry args={[1.28, 40, 36]} />
          <primitive object={solarMat} attach="material" />
        </mesh>
        <mesh ref={coronaRef}>
          <planeGeometry args={[6.8, 6.8]} />
          <primitive object={coronaMat} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.045, 0.045, 7.6, 12]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <group rotation={[0.12, 0, -0.06]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.25, 0.055, 12, 96]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        </group>
        <group ref={armillaryRef}>
          <mesh rotation={[0.38, 0.25, 0.14]}>
            <torusGeometry args={[2.35, 0.042, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh rotation={[-0.48, 0.72, 0.28]}>
            <torusGeometry args={[3.65, 0.028, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        </group>
        <group ref={innerArmRef}>
          <mesh position={[1.45, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 2.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[2.9, 0.36, 0]}>
            <sphereGeometry args={[0.28, 24, 24]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} color="#D4A672" roughness={0.78} />
          </mesh>
        </group>
        <group ref={outerArmRef}>
          <mesh position={[1.95, -0.35, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 3.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[3.9, 0.28, 0]}>
            <sphereGeometry args={[0.38, 24, 24]} />
            <meshStandardMaterial map={pbr.lunarAlbedo} color="#8BA2BA" roughness={0.8} />
          </mesh>
        </group>
      </group>

      {/* Luminous Golden "Prime Radiant" (心理史学光仪) hovering cleanly above credenza */}
      <group ref={radiantRef} position={[Math.cos(radA) * 13.8, 6.25, Math.sin(radA) * 13.8]} scale={1.12}>
        <lineSegments geometry={radiantEdgesGeo}>
          <lineBasicMaterial color="#FFE394" transparent opacity={0.95} />
        </lineSegments>
        <mesh scale={0.42}>
          <sphereGeometry args={[1.45, 28, 24]} />
          <meshStandardMaterial color="#FFF6D6" emissive="#FFD070" emissiveIntensity={1.85} transparent opacity={0.92} />
        </mesh>
        <mesh scale={0.78}>
          <octahedronGeometry args={[1.4, 0]} />
          <meshBasicMaterial color="#FFBA52" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[2.35, 0.048, 10, 64]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <mesh rotation={[0.42, 0.35, Math.PI * 0.28]}>
          <torusGeometry args={[2.75, 0.032, 10, 64]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <mesh rotation={[Math.PI * 0.22, -0.5, 0]}>
          <torusGeometry args={[2.08, 0.016, 8, 64]} />
          <meshBasicMaterial color="#FFE394" transparent opacity={0.48} />
        </mesh>
        {[-2.35, 2.35].map((px) => (
          <mesh key={`cap-${px}`} position={[px, 0, 0]}>
            <sphereGeometry args={[0.11, 10, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          const rr = 1.9 + (i % 3) * 0.42;
          const yy = Math.sin(i * 1.9) * 1.15;
          return (
            <sprite key={`pn-${i}`} position={[Math.cos(a) * rr, yy, Math.sin(a) * rr]} scale={[0.36, 0.36, 1]}>
              <spriteMaterial map={nodeStarTex} color="#FFE8A8" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.82} />
            </sprite>
          );
        })}
        <pointLight intensity={3.2} distance={14} color="#FFD280" />
      </group>

      {/* Hero Hollow Cassini-division Saturn framed gracefully beneath right stair arch */}
      <group ref={saturnGroupRef} position={[Math.cos(satA) * 25.5, 0.2, Math.sin(satA) * 25.5]} scale={0.54}>
        <mesh>
          <sphereGeometry args={[5.4, 48, 36]} />
          <meshStandardMaterial map={pbr.saturnAlbedo} roughness={0.84} metalness={0.02} />
        </mesh>
        <mesh geometry={saturnRingGeo} rotation={[Math.PI * 0.41, 0.28, 0.14]}>
          <meshStandardMaterial map={pbr.saturnRingMap} transparent roughness={0.85} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[9.4, 1.4, 2.2]}>
          <sphereGeometry args={[0.62, 20, 20]} />
          <meshStandardMaterial color="#D4BE98" roughness={0.88} />
        </mesh>
      </group>
    </CulledFloor>
  );
};

/** 16F · 刘慈欣 · 三体水滴 (Three Suns w/ layered plasma coronas + mirror-silver Droplet w/ feathered plasma wake + Sophon lattice + Milky Way) */
export const Floor16LiuCixinThreeBody: React.FC = () => {
  const galaxyGroupRef = useRef<THREE.Group>(null);
  const dropletRef = useRef<THREE.Group>(null);
  const sophonRef = useRef<THREE.Group>(null);
  const coronaGRef = useRef<THREE.Group>(null);
  const coronaORef = useRef<THREE.Group>(null);
  const coronaMRef = useRef<THREE.Group>(null);
  const galaxyMat = useMemo(() => createGalaxyPointsMaterial(), []);
  const nebulaMat = useMemo(() => createMilkyWayNebulaMaterial(), []);
  const dustLaneMat = useMemo(() => createGalacticDustLaneMaterial(), []);
  // Soft radial bloom sprites backing the layered polar plasma corona billboards
  const glowG = useMemo(() => createSoftGlowTexture('#FFF4CC', '#FF9C2E'), []);
  const glowO = useMemo(() => createSoftGlowTexture('#F0F8FF', '#58B4FF'), []);
  const glowM = useMemo(() => createSoftGlowTexture('#FFE0CE', '#E84432'), []);
  const nozzleGlowTex = useMemo(() => createSoftGlowTexture('#FFFFFF', '#64D0FF'), []);

  const sunGMat = useMemo(() => {
    const m = createSolarPhotosphereMaterial();
    m.uniforms.uCore.value.set('#FFF8DF');
    m.uniforms.uMid.value.set('#FF9420');
    m.uniforms.uLimb.value.set('#9E2D06');
    return m;
  }, []);
  const sunOMat = useMemo(() => {
    const m = createSolarPhotosphereMaterial();
    m.uniforms.uCore.value.set('#FFFFFF');
    m.uniforms.uMid.value.set('#68C2FF');
    m.uniforms.uLimb.value.set('#144FA8');
    return m;
  }, []);
  const sunMMat = useMemo(() => {
    const m = createSolarPhotosphereMaterial();
    m.uniforms.uCore.value.set('#FFDFB8');
    m.uniforms.uMid.value.set('#E23D24');
    m.uniforms.uLimb.value.set('#640B0B');
    return m;
  }, []);

  // Multi-layered animated solar corona plasma shaders (camera-facing PlaneGeometry billboards -> zero UV bar artifacts!)
  const plasmaGInner = useMemo(() => createLayeredPlasmaCoronaMaterial('#FFF6D4', '#FFA838', '#C43E0C', 0.42, 1.3, 0.78, 0.55), []);
  const plasmaGOuter = useMemo(() => createLayeredPlasmaCoronaMaterial('#FFE298', '#FF8422', '#822208', -0.22, 4.7, 0.46, 0.85), []);
  const plasmaOInner = useMemo(() => createLayeredPlasmaCoronaMaterial('#F4FAFF', '#6EC6FF', '#1E64C8', 0.55, 2.8, 0.82, 0.52), []);
  const plasmaOOuter = useMemo(() => createLayeredPlasmaCoronaMaterial('#CBEBFF', '#469EFF', '#123A88', -0.28, 7.1, 0.48, 0.88), []);
  const plasmaMInner = useMemo(() => createLayeredPlasmaCoronaMaterial('#FFE4CA', '#F04E30', '#7C1010', 0.34, 5.2, 0.78, 0.58), []);
  const plasmaMOuter = useMemo(() => createLayeredPlasmaCoronaMaterial('#FFB494', '#C82B20', '#4A0808', -0.18, 9.4, 0.46, 0.84), []);

  // Feathered nested volumetric plasma wake shaders behind the Droplet
  const wakeOuterMat = useMemo(() => createDropletPlasmaWakeMaterial('#C6F0FF', '#4FB8FF', '#1448A8', 0.52), []);
  const wakeInnerMat = useMemo(() => createDropletPlasmaWakeMaterial('#FFFFFF', '#94E4FF', '#2C8CE8', 0.76), []);

  // Precision strong-interaction teardrop geometry (`水滴`: nose at z=-0.91, tail tip at z=+1.69)
  const dropletGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22; // 0 = rounded nose, 1 = tapered tail tip
      const y = (t - 0.35) * 2.6;
      const r = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.58) * 0.72;
      pts.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    const g = new THREE.LatheGeometry(pts, 28);
    g.rotateX(Math.PI * 0.5);
    return g;
  }, []);

  const { positions, colors, sizes } = useMemo(() => {
    const count = 6000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const cCore = new THREE.Color('#DCEBFF');
    const cMid = new THREE.Color('#9EC4F0');
    const cArm = new THREE.Color('#708EB8');
    const tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const arm = i % 2;
      const frac = Math.pow(i / count, 0.85);
      const r = 2.6 + frac * 34.0;
      const spin = frac * Math.PI * 4.4;
      const angle = arm * Math.PI + spin + Math.sin(i * 12.9898) * 0.44;
      const spread = (1.15 - frac * 0.45) * 1.85;
      pos[i * 3] = Math.cos(angle) * r + Math.cos(i * 4.3) * Math.sin(i * 1.7) * spread;
      pos[i * 3 + 1] = Math.sin(i * 7.7) * (1.4 - frac * 0.8) * 0.85;
      pos[i * 3 + 2] = Math.sin(angle) * r + Math.sin(i * 3.1) * Math.cos(i * 2.3) * spread;
      tmp.copy(frac < 0.25 ? cCore : cMid).lerp(frac < 0.25 ? cMid : cArm, frac < 0.25 ? frac / 0.25 : (frac - 0.25) / 0.75);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      sz[i] = 0.31 + (i % 7) * 0.09;
    }
    return { positions: pos, colors: col, sizes: sz };
  }, []);

  useDispose([
    galaxyMat,
    nebulaMat,
    dustLaneMat,
    sunGMat,
    sunOMat,
    sunMMat,
    plasmaGInner,
    plasmaGOuter,
    plasmaOInner,
    plasmaOOuter,
    plasmaMInner,
    plasmaMOuter,
    wakeOuterMat,
    wakeInnerMat,
    dropletGeo,
  ]);

  useFrame((state, delta) => {
    if (!isFloorNear(15, 0.85)) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    sunGMat.uniforms.uTime.value = t * 0.85;
    sunOMat.uniforms.uTime.value = t * 1.15 + 3.1;
    sunMMat.uniforms.uTime.value = t * 0.68 + 6.4;
    plasmaGInner.uniforms.uTime.value = t;
    plasmaGOuter.uniforms.uTime.value = t;
    plasmaOInner.uniforms.uTime.value = t;
    plasmaOOuter.uniforms.uTime.value = t;
    plasmaMInner.uniforms.uTime.value = t;
    plasmaMOuter.uniforms.uTime.value = t;
    wakeOuterMat.uniforms.uTime.value = t;
    wakeInnerMat.uniforms.uTime.value = t;
    const camPos = state.camera.position;
    if (coronaGRef.current) coronaGRef.current.lookAt(camPos);
    if (coronaORef.current) coronaORef.current.lookAt(camPos);
    if (coronaMRef.current) coronaMRef.current.lookAt(camPos);
    if (galaxyGroupRef.current) galaxyGroupRef.current.rotation.y += dt * 0.02;
    if (sophonRef.current) {
      sophonRef.current.rotation.y += dt * 0.05;
      sophonRef.current.rotation.z -= dt * 0.025;
    }
    if (dropletRef.current) {
      const a = 2.24 + Math.sin(t * 0.35) * 0.03;
      dropletRef.current.position.set(Math.cos(a) * 11.4, 7.15 + Math.sin(t * 0.7) * 0.14, Math.sin(a) * 11.4);
      // Angled cleanly broadside (dotView ~ +0.08, dotRight ~ +0.97) so feathered cyan plasma wake trails right toward the blue sun!
      dropletRef.current.rotation.set(0.06, -a - 0.36, 0.08);
    }
  });

  return (
    <CulledFloor floorIdx={15}>
      <group ref={galaxyGroupRef} position={[0, 5.0, 0]} rotation={[0.22, 0, -0.14]}>
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
            <bufferAttribute attach="attributes-color" count={colors.length / 3} array={colors} itemSize={3} />
            <bufferAttribute attach="attributes-aSize" count={sizes.length} array={sizes} itemSize={1} />
          </bufferGeometry>
          <primitive object={galaxyMat} attach="material" />
        </points>
        <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[50, 50]} />
          <primitive object={nebulaMat} attach="material" />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[48, 48]} />
          <primitive object={dustLaneMat} attach="material" />
        </mesh>
      </group>

      {/* THREE SUNS (三日凌空): Layered camera-facing polar plasma corona shaders + soft radial bloom */}
      <group position={[Math.cos(2.18) * 28, 8.2, Math.sin(2.18) * 28]}>
        <mesh>
          <sphereGeometry args={[3.1, 32, 24]} />
          <primitive object={sunGMat} attach="material" />
        </mesh>
        <sprite scale={[10.5, 10.5, 1]}>
          <spriteMaterial map={glowG} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.34} />
        </sprite>
        <group ref={coronaGRef}>
          <mesh position={[0, 0, 0.2]}>
            <planeGeometry args={[11.2, 11.2]} />
            <primitive object={plasmaGInner} attach="material" />
          </mesh>
          <mesh position={[0, 0, -0.1]}>
            <planeGeometry args={[16.2, 16.2]} />
            <primitive object={plasmaGOuter} attach="material" />
          </mesh>
        </group>
      </group>
      <group position={[Math.cos(2.74) * 32, 10.6, Math.sin(2.74) * 32]}>
        <mesh>
          <sphereGeometry args={[2.25, 32, 24]} />
          <primitive object={sunOMat} attach="material" />
        </mesh>
        <sprite scale={[8.2, 8.2, 1]}>
          <spriteMaterial map={glowO} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.38} />
        </sprite>
        <group ref={coronaORef}>
          <mesh position={[0, 0, 0.2]}>
            <planeGeometry args={[8.4, 8.4]} />
            <primitive object={plasmaOInner} attach="material" />
          </mesh>
          <mesh position={[0, 0, -0.1]}>
            <planeGeometry args={[12.8, 12.8]} />
            <primitive object={plasmaOOuter} attach="material" />
          </mesh>
        </group>
      </group>
      <group position={[Math.cos(3.04) * 30, 8.95, Math.sin(3.04) * 30]}>
        <mesh>
          <sphereGeometry args={[2.7, 32, 24]} />
          <primitive object={sunMMat} attach="material" />
        </mesh>
        <sprite scale={[9.4, 9.4, 1]}>
          <spriteMaterial map={glowM} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.36} />
        </sprite>
        <group ref={coronaMRef}>
          <mesh position={[0, 0, 0.2]}>
            <planeGeometry args={[9.8, 9.8]} />
            <primitive object={plasmaMInner} attach="material" />
          </mesh>
          <mesh position={[0, 0, -0.1]}>
            <planeGeometry args={[14.4, 14.4]} />
            <primitive object={plasmaMOuter} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Chaotic hairline 3-body orbit arcs behind the Three Suns */}
      <group position={[Math.cos(2.62) * 30, 8.6, Math.sin(2.62) * 30]} rotation={[0.45, -0.35, 0.22]}>
        <mesh>
          <torusGeometry args={[8.4, 0.022, 6, 96]} />
          <meshBasicMaterial color="#F2D492" transparent opacity={0.28} />
        </mesh>
        <mesh rotation={[0.72, 0.52, -0.3]}>
          <torusGeometry args={[10.2, 0.018, 6, 96]} />
          <meshBasicMaterial color="#8AC8FF" transparent opacity={0.22} />
        </mesh>
      </group>

      {/* Hero Mirror-Chrome Strong-Interaction "Droplet" Probe (水滴) w/ sleek tapered plasma wake & boosted specular mirror */}
      <group ref={dropletRef} position={[Math.cos(2.24) * 11.4, 7.15, Math.sin(2.24) * 11.4]}>
        <mesh geometry={dropletGeo} scale={1.12}>
          <meshPhysicalMaterial
            color="#FFFFFF"
            emissive="#C8E2FF"
            emissiveIntensity={0.46}
            metalness={1.0}
            roughness={0.006}
            clearcoat={1.0}
            clearcoatRoughness={0.006}
            reflectivity={1.0}
            envMapIntensity={5.4}
          />
        </mesh>
        {/* Subtle crisp starlight mirror glint along rounded forward nose crest */}
        <sprite position={[-0.18, 0.28, -0.58]} scale={[0.92, 0.92, 1]}>
          <spriteMaterial map={nozzleGlowTex} color="#FFFFFF" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.44} />
        </sprite>
        {/* Subtle focused ion-pinch glow precisely at tail tip (no detached giant round orb!) */}
        <sprite position={[0, 0, 1.88]} scale={[0.64, 0.64, 1]}>
          <spriteMaterial map={nozzleGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.68} />
        </sprite>
        {/* Outer sleek tapered feathered cerulean plasma trail (vUv.y=1 at z=1.80 -> vUv.y=0 at z=8.0) */}
        <mesh position={[0, 0, 4.90]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <cylinderGeometry args={[0.10, 0.62, 6.2, 22, 1, true]} />
          <primitive object={wakeOuterMat} attach="material" />
        </mesh>
        {/* Inner hot white-cyan plasma core jet */}
        <mesh position={[0, 0, 3.65]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.24, 3.7, 18, 1, true]} />
          <primitive object={wakeInnerMat} attach="material" />
        </mesh>
        <pointLight position={[0, 0, 1.9]} intensity={2.2} distance={12} color="#7AD4FF" />
      </group>

      {/* Sophon Cosmic Unfolding Lattice (智子展开) — tilted cleanly clear of left amber sun! */}
      <group ref={sophonRef} position={[0, 2.4, 0]}>
        <mesh rotation={[0.32, 0.25, 0.14]}>
          <icosahedronGeometry args={[19.5, 1]} />
          <meshBasicMaterial color="#7BC4FF" wireframe transparent opacity={0.12} />
        </mesh>
        <mesh rotation={[Math.PI * 0.44, 0.28, -0.26]}>
          <torusGeometry args={[17.2, 0.028, 8, 96]} />
          <meshBasicMaterial color="#D8BA74" transparent opacity={0.38} />
        </mesh>
      </group>
    </CulledFloor>
  );
};
