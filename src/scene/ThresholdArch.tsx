import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  ART_STYLE_INDEX,
  SPIRAL_CONFIG,
  pilgrimTelemetry,
  type FloorRealm,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { acoustics } from '../audio/acoustics';
import { getProceduralPBRSuite } from './pbrTextures';
import { FORMA_MODEL_PATHS, preloadActFormaModels, useEnhancedGLTF } from './FormaAssets';

const FH = SPIRAL_CONFIG.floorHeight;
const STAIR_R = SPIRAL_CONFIG.stairRadius;
const TREAD_TOP_OFF = SPIRAL_CONFIG.treadTopOffset;

const PORTAL_VEIL_VERT = /* glsl */ `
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
`;

const PORTAL_VEIL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uAccent;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 centered = vUv * 2.0 - 1.0;
    float archMask = 1.0 - smoothstep(0.84, 1.0, abs(centered.x));
    float bottomFade = smoothstep(0.0, 0.10, vUv.y);
    float topFade = 1.0 - smoothstep(0.86, 1.0, vUv.y);

    float flowA = noise(vec2(vUv.x * 3.4 + sin(uTime * 0.42) * 0.32, vUv.y * 4.2 - uTime * 0.30));
    float flowB = noise(vec2(vUv.x * 6.2 - cos(uTime * 0.35) * 0.28, vUv.y * 5.8 - uTime * 0.48));
    float flow = flowA * 0.65 + flowB * 0.35;

    float curtain = sin((vUv.y * 10.5 - uTime * 1.25) + flow * 4.0) * 0.5 + 0.5;
    float radial = length(vec2(centered.x * 1.05, (vUv.y - 0.52) * 1.18));
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.5);

    // Jewel-toned translucent iridescent veil tinted by the upcoming Act palette
    vec3 jewelA = mix(uColorA, vec3(0.22, 0.34, 0.62), 0.32);
    vec3 jewelB = mix(uColorB, uAccent, 0.45);
    vec3 col = mix(jewelA, jewelB, clamp(vUv.y * 0.72 + flow * 0.42, 0.0, 1.0));
    col = mix(col, uAccent * 1.28, smoothstep(0.45, 0.92, curtain * 0.65 + fresnel * 0.65) * 0.68);

    // Crisp luminous concentric meridian crest rings + delicate shimmering gold-dust motes
    float ringOuter = smoothstep(0.055, 0.0, abs(radial - (0.76 + sin(uTime * 0.7) * 0.02)));
    float ringInner = smoothstep(0.035, 0.0, abs(radial - (0.48 - cos(uTime * 0.9) * 0.02)));
    float rimGlow = smoothstep(0.70, 0.98, abs(centered.x)) * 0.55;
    vec2 cellUv = fract(vec2(vUv.x * 16.0, vUv.y * 22.0 - uTime * 0.42)) - 0.5;
    vec2 cellId = floor(vec2(vUv.x * 16.0, vUv.y * 22.0 - uTime * 0.42));
    float moteRand = hash(cellId);
    float mote = smoothstep(0.16, 0.0, length(cellUv - (moteRand - 0.5) * 0.35)) * step(0.84, moteRand) * (0.65 + 0.35 * sin(uTime * 2.6 + moteRand * 19.0));
    float shimmerBand = exp(-pow((vUv.y - fract(uTime * 0.14)) * 7.5, 2.0)) * 0.18 * (0.5 + 0.5 * flow);
    col += uAccent * (ringOuter * 0.58 + ringInner * 0.40 + rimGlow * 0.62 + mote * 0.75 + shimmerBand);

    float alpha = archMask * bottomFade * topFade * (0.24 + 0.24 * flow + 0.26 * fresnel + 0.22 * ringOuter + 0.14 * ringInner + rimGlow * 0.25 + mote * 0.28 + shimmerBand * 0.35);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));
  }
`;

function applyMeterBoxUVs(geo: THREE.BufferGeometry, metersPerTile = 1.8): void {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.1, metersPerTile);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function buildArchGeometries() {
  // Clear inner width: 2.08m (-1.04..+1.04), clear height: 3.60m above tread top (0.14 -> 3.74)
  // Outer edge sits at 4.8 + 1.28 = 6.08m (portal rib 6.21m), nesting cleanly beside r=6.55m credenza
  const innerHalfW = 1.04;
  const springY = 2.56 + TREAD_TOP_OFF; // 2.70m
  const outerHalfW = 1.28;
  const archThickness = 0.42;

  const shape = new THREE.Shape();
  shape.moveTo(-outerHalfW, -0.35);
  shape.lineTo(-innerHalfW, -0.35);
  shape.lineTo(-innerHalfW, springY);
  shape.absarc(0, springY, innerHalfW, Math.PI, 0, true);
  shape.lineTo(innerHalfW, -0.35);
  shape.lineTo(outerHalfW, -0.35);
  shape.lineTo(outerHalfW, springY);
  shape.absarc(0, springY, outerHalfW, 0, Math.PI, false);
  shape.closePath();

  const archBodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: archThickness,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  archBodyGeo.translate(0, 0, -archThickness * 0.5);
  applyMeterBoxUVs(archBodyGeo, 1.8);

  // Inner brass archivolt trim rib
  const trimShape = new THREE.Shape();
  trimShape.moveTo(-innerHalfW - 0.05, -0.15);
  trimShape.lineTo(-innerHalfW + 0.02, -0.15);
  trimShape.lineTo(-innerHalfW + 0.02, springY);
  trimShape.absarc(0, springY, innerHalfW - 0.02, Math.PI, 0, true);
  trimShape.lineTo(innerHalfW - 0.02, -0.15);
  trimShape.lineTo(innerHalfW + 0.05, -0.15);
  trimShape.lineTo(innerHalfW + 0.05, springY);
  trimShape.absarc(0, springY, innerHalfW + 0.05, 0, Math.PI, false);
  trimShape.closePath();

  const brassTrimGeo = new THREE.ExtrudeGeometry(trimShape, {
    depth: archThickness + 0.07,
    curveSegments: 28,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  brassTrimGeo.translate(0, 0, -(archThickness + 0.07) * 0.5);
  applyMeterBoxUVs(brassTrimGeo, 1.4);

  // Outer sculpted portal rib for Act transition portals
  const portalOuterShape = new THREE.Shape();
  portalOuterShape.moveTo(-outerHalfW - 0.13, -0.35);
  portalOuterShape.lineTo(-outerHalfW - 0.03, -0.35);
  portalOuterShape.lineTo(-outerHalfW - 0.03, springY + 0.06);
  portalOuterShape.absarc(0, springY + 0.06, outerHalfW + 0.03, Math.PI, 0, true);
  portalOuterShape.lineTo(outerHalfW + 0.03, -0.35);
  portalOuterShape.lineTo(outerHalfW + 0.13, -0.35);
  portalOuterShape.lineTo(outerHalfW + 0.13, springY + 0.06);
  portalOuterShape.absarc(0, springY + 0.06, outerHalfW + 0.13, 0, Math.PI, false);
  portalOuterShape.closePath();

  const portalOuterRibGeo = new THREE.ExtrudeGeometry(portalOuterShape, {
    depth: archThickness + 0.18,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  portalOuterRibGeo.translate(0, 0, -(archThickness + 0.18) * 0.5);
  applyMeterBoxUVs(portalOuterRibGeo, 1.4);

  // Carved tapered trapezoidal keystone voussoir
  const ksShape = new THREE.Shape();
  ksShape.moveTo(-0.14, -0.22);
  ksShape.lineTo(0.14, -0.22);
  ksShape.lineTo(0.22, 0.20);
  ksShape.lineTo(-0.22, 0.20);
  ksShape.closePath();
  const keystoneGeo = new THREE.ExtrudeGeometry(ksShape, {
    depth: archThickness + 0.12,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  keystoneGeo.translate(0, 0, -(archThickness + 0.12) * 0.5);
  applyMeterBoxUVs(keystoneGeo, 1.0);

  // Carved relief voussoir band running concentrically between inner & outer arch rings
  const reliefRIn = innerHalfW + 0.085;
  const reliefROut = outerHalfW - 0.065;
  const reliefShape = new THREE.Shape();
  reliefShape.moveTo(-reliefROut, springY);
  reliefShape.lineTo(-reliefRIn, springY);
  reliefShape.absarc(0, springY, reliefRIn, Math.PI, 0, true);
  reliefShape.lineTo(reliefROut, springY);
  reliefShape.absarc(0, springY, reliefROut, 0, Math.PI, false);
  reliefShape.closePath();
  const reliefBandGeo = new THREE.ExtrudeGeometry(reliefShape, {
    depth: archThickness + 0.095,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  reliefBandGeo.translate(0, 0, -(archThickness + 0.095) * 0.5);
  applyMeterBoxUVs(reliefBandGeo, 1.4);

  // Delicate gilded concentric inner archivolt fillet beading
  const filletRIn = innerHalfW + 0.052;
  const filletROut = innerHalfW + 0.074;
  const filletShape = new THREE.Shape();
  filletShape.moveTo(-filletROut, springY);
  filletShape.lineTo(-filletRIn, springY);
  filletShape.absarc(0, springY, filletRIn, Math.PI, 0, true);
  filletShape.lineTo(filletROut, springY);
  filletShape.absarc(0, springY, filletROut, 0, Math.PI, false);
  filletShape.closePath();
  const innerFilletGeo = new THREE.ExtrudeGeometry(filletShape, {
    depth: archThickness + 0.125,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  innerFilletGeo.translate(0, 0, -(archThickness + 0.125) * 0.5);

  // Exact curved arch-shaped portal veil plane filling the clear opening
  const veilShape = new THREE.Shape();
  veilShape.moveTo(-innerHalfW, TREAD_TOP_OFF);
  veilShape.lineTo(-innerHalfW, springY);
  veilShape.absarc(0, springY, innerHalfW, Math.PI, 0, true);
  veilShape.lineTo(innerHalfW, TREAD_TOP_OFF);
  veilShape.closePath();
  const veilGeo = new THREE.ShapeGeometry(veilShape, 28);
  // Normalize UVs strictly to [0..1]
  veilGeo.computeBoundingBox();
  const bb = veilGeo.boundingBox!;
  const pos = veilGeo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const w = Math.max(0.01, bb.max.x - bb.min.x);
  const h = Math.max(0.01, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = (pos.getX(i) - bb.min.x) / w;
    uvs[i * 2 + 1] = (pos.getY(i) - bb.min.y) / h;
  }
  veilGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  return {
    archBodyGeo,
    brassTrimGeo,
    portalOuterRibGeo,
    keystoneGeo,
    reliefBandGeo,
    innerFilletGeo,
    veilGeo,
    springY,
    outerHalfW,
    innerHalfW,
    archThickness,
  };
}

const PortalArchReliefOrnament: React.FC<{ actIndex: number }> = React.memo(({ actIndex }) => {
  const reliefRaw = useEnhancedGLTF(FORMA_MODEL_PATHS.portalArchRelief);
  const reliefModel = useMemo(() => {
    const clone = reliefRaw.clone(true);
    clone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    return clone;
  }, [reliefRaw]);

  useEffect(() => {
    const clampedAct = Math.max(1, Math.min(5, actIndex + 1)) as 1 | 2 | 3 | 4 | 5;
    preloadActFormaModels(clampedAct);
  }, [actIndex]);

  // Exact fit from GLB bounds (#27): arch_bead r=1.84m springY=2.98m, keystone minY=4.74m.
  // Scale [0.63, 0.83, 0.56] -> inner span ±1.159m (> ±1.04m), keystone minY=3.914m (> 3.74m apex!), base flush at y=-0.02m.
  return (
    <primitive
      object={reliefModel}
      position={[0, -0.02, 0]}
      scale={[0.63, 0.83, 0.56]}
    />
  );
});
PortalArchReliefOrnament.displayName = 'PortalArchReliefOrnament';

interface SingleArchProps {
  floor: FloorRealm;
  geoms: ReturnType<typeof buildArchGeometries>;
  pbr: ReturnType<typeof getProceduralPBRSuite>;
  travNormalScale: THREE.Vector2;
  brassNormalScale: THREE.Vector2;
  groupRef: (el: THREE.Group | null) => void;
}

const SingleThresholdArch: React.FC<SingleArchProps> = React.memo(
  ({ floor, geoms, pbr, travNormalScale, brassNormalScale, groupRef }) => {
    const veilMatRef = useRef<THREE.ShaderMaterial>(null);

    const veilMat = useMemo(() => {
      if (!floor.hasActPortal) return null;
      return new THREE.ShaderMaterial({
        vertexShader: PORTAL_VEIL_VERT,
        fragmentShader: PORTAL_VEIL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color(floor.atmosphere.skyHorizon) },
          uColorB: { value: new THREE.Color(floor.atmosphere.dirColor) },
          uAccent: { value: new THREE.Color(floor.atmosphere.lanternColor) },
        },
      });
    }, [floor]);

    useEffect(() => {
      return () => {
        veilMat?.dispose();
      };
    }, [veilMat]);

    useFrame((state) => {
      if (veilMatRef.current) {
        veilMatRef.current.uniforms.uTime.value = state.clock.elapsedTime;
      }
    });

    const isPortal = floor.hasActPortal;
    const apexY = geoms.springY + geoms.outerHalfW;

    return (
      <group
        ref={groupRef}
        position={[STAIR_R, floor.index * FH, 0]}
        visible={false}
      >
        {/* Main Honed-Travertine Arch (satin limestone finish, zero dimpled bevel sparkle) */}
        <mesh geometry={geoms.archBodyGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            color={isPortal ? '#F4EEE2' : '#EFE8DB'}
            roughness={0.94}
            metalness={0.0}
            envMapIntensity={0.68}
          />
        </mesh>

        {/* Brushed-Brass Inner Archivolt Rib */}
        <mesh geometry={geoms.brassTrimGeo} receiveShadow>
          <meshStandardMaterial
            color="#D4B879"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.54}
            metalness={0.76}
            envMapIntensity={0.92}
          />
        </mesh>

        {/* Grounded Pier Plinth Collars & Springing-Line Carved Impost Moldings */}
        {[-1, 1].map((side) => (
          <React.Fragment key={`pier-${side}`}>
            <mesh
              position={[side * (geoms.innerHalfW + 0.18), -0.06, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.48, 0.56, 0.58]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                color="#DDD5C5"
                roughness={0.96}
              />
            </mesh>
            <mesh
              position={[side * (geoms.innerHalfW + 0.12), geoms.springY - 0.04, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.38, 0.11, 0.56]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                color="#E5DDD0"
                roughness={0.88}
              />
            </mesh>
            <mesh
              position={[side * (geoms.innerHalfW + 0.12), geoms.springY - 0.11, 0]}
              receiveShadow
            >
              <boxGeometry args={[0.34, 0.04, 0.52]} />
              <meshStandardMaterial color="#C8A866" roughness={0.38} metalness={0.84} />
            </mesh>
          </React.Fragment>
        ))}

        {/* Sculpted Beveled Keystone Voussoir & Brass Medallion Boss */}
        <group position={[0, apexY - 0.14, 0]}>
          <mesh geometry={geoms.keystoneGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={travNormalScale}
              roughnessMap={pbr.travertineRoughness}
              color="#ECE4D5"
              roughness={0.84}
            />
          </mesh>
          <mesh position={[0, -0.01, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.62, 20]} />
            <meshStandardMaterial color="#C9A862" roughness={0.32} metalness={0.86} />
          </mesh>
        </group>
        <mesh position={[0, TREAD_TOP_OFF + 0.006, 0]} receiveShadow>
          <boxGeometry args={[geoms.innerHalfW * 1.98, 0.014, 0.18]} />
          <meshStandardMaterial
            color="#D4AF63"
            emissive={isPortal ? floor.atmosphere.lanternColor : '#000000'}
            emissiveIntensity={isPortal ? 0.35 : 0.0}
            roughness={0.38}
            metalness={0.86}
          />
        </mesh>

        {/* Ornate Double-Ribbed Act Transition Literary Portal + Watertight Forma Fluted Pilaster Relief */}
        {isPortal && veilMat && (
          <>
            <PortalArchReliefOrnament actIndex={floor.actIndex} />
            <mesh geometry={geoms.portalOuterRibGeo} castShadow receiveShadow>
              <meshStandardMaterial
                color="#C9A862"
                normalMap={pbr.brassNormal}
                normalScale={brassNormalScale}
                roughnessMap={pbr.brassRoughness}
                roughness={0.52}
                metalness={0.76}
                envMapIntensity={0.92}
              />
            </mesh>

            {/* Carved Limestone Voussoir Relief Band & Gilded Concentric Archivolt Fillet */}
            <mesh geometry={geoms.reliefBandGeo} castShadow receiveShadow>
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                color="#EEE6D8"
                roughness={0.9}
                metalness={0.0}
                envMapIntensity={0.72}
              />
            </mesh>
            <mesh geometry={geoms.innerFilletGeo} receiveShadow>
              <meshStandardMaterial
                color="#D8B872"
                roughness={0.34}
                metalness={0.86}
                envMapIntensity={1.0}
              />
            </mesh>

            {/* Radial Brushed-Brass Voussoir Studs framing the carved arch curve */}
            {[0.18, 0.30, 0.42, 0.58, 0.70, 0.82].map((frac, idx) => {
              const a = Math.PI * (1 - frac);
              const r = (geoms.innerHalfW + geoms.outerHalfW) * 0.5 + 0.01;
              return (
                <mesh
                  key={`vstud-${idx}`}
                  position={[Math.cos(a) * r, geoms.springY + Math.sin(a) * r, 0]}
                  rotation={[Math.PI * 0.5, 0, 0]}
                >
                  <cylinderGeometry args={[0.028, 0.032, geoms.archThickness + 0.14, 12]} />
                  <meshStandardMaterial color="#D4B26B" roughness={0.32} metalness={0.86} />
                </mesh>
              );
            })}

            {/* Twin Concentric Brushed-Brass Meridian Crest Rings */}
            <group position={[0, apexY + 0.52, 0]}>
              <mesh rotation={[0, 0, 0]}>
                <torusGeometry args={[0.56, 0.036, 12, 40]} />
                <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
              </mesh>
              <mesh rotation={[0, Math.PI * 0.32, 0.25]}>
                <torusGeometry args={[0.42, 0.024, 10, 36]} />
                <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.11, 16, 12]} />
                <meshStandardMaterial
                  color="#FFF2CC"
                  emissive={floor.atmosphere.lanternColor}
                  emissiveIntensity={0.95}
                  roughness={0.2}
                />
              </mesh>
            </group>

            {/* Luminous Painterly Portal Veil + subtle warm bounce light */}
            <mesh geometry={geoms.veilGeo} renderOrder={4}>
              <primitive object={veilMat} ref={veilMatRef} attach="material" />
            </mesh>
            <pointLight
              position={[0, 1.9, 0.2]}
              color={floor.atmosphere.lanternColor}
              intensity={2.2}
              distance={6.8}
              decay={2.0}
            />
          </>
        )}
      </group>
    );
  }
);
SingleThresholdArch.displayName = 'SingleThresholdArch';

export const ThresholdArches: React.FC = () => {
  const worldPack = useWorldStore((s) => s.worldPack);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const geoms = useMemo(() => buildArchGeometries(), []);

  useEffect(() => {
    return () => {
      geoms.archBodyGeo.dispose();
      geoms.brassTrimGeo.dispose();
      geoms.portalOuterRibGeo.dispose();
      geoms.keystoneGeo.dispose();
      geoms.reliefBandGeo.dispose();
      geoms.innerFilletGeo.dispose();
      geoms.veilGeo.dispose();
    };
  }, [geoms]);

  const travNormalScale = useMemo(() => new THREE.Vector2(0.14, 0.14), []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.16, 0.16), []);

  const archRefs = useRef<Array<THREE.Group | null>>([]);
  const prevFloorRef = useRef<number | null>(null);

  // Render arches for boundaries 2F..19F (exclude 20F floorIdx===19 so the Sanctuary rotunda stays sacred & unobstructed!)
  const boundaryFloors = useMemo(() => worldPack.floors.slice(1, 19), [worldPack.floors]);

  useFrame(() => {
    const curFloor = Math.min(
      SPIRAL_CONFIG.totalFloors - 1,
      Math.max(0, pilgrimTelemetry.currentFloorIndex)
    );

    // Strictly isolate arches to current floor's entrance (behind) and exit (ahead)
    for (let i = 0; i < boundaryFloors.length; i++) {
      const fIdx = boundaryFloors[i].index;
      const grp = archRefs.current[i];
      if (grp) {
        grp.visible = fIdx === curFloor || fIdx === curFloor + 1;
      }
    }

    // Detect integer floor boundary crossing to fire radial literary style wave + chime
    if (prevFloorRef.current === null) {
      prevFloorRef.current = curFloor;
      return;
    }

    if (curFloor !== prevFloorRef.current) {
      const prevIdx = prevFloorRef.current;
      prevFloorRef.current = curFloor;
      const prevFloor = worldPack.floors[prevIdx];
      const nextFloor = worldPack.floors[curFloor];
      if (prevFloor && nextFloor && Math.abs(curFloor - prevIdx) === 1) {
        const fromStyle = ART_STYLE_INDEX[prevFloor.artStyle];
        const toStyle = ART_STYLE_INDEX[nextFloor.artStyle];
        pilgrimTelemetry.triggerStyleWave(fromStyle, toStyle, 0.5, 0.5);
        acoustics.playArchChime(nextFloor.actIndex);
      }
    }
  });

  return (
    <group>
      {boundaryFloors.map((floor, i) => (
        <SingleThresholdArch
          key={`threshold-arch-${floor.id}`}
          floor={floor}
          geoms={geoms}
          pbr={pbr}
          travNormalScale={travNormalScale}
          brassNormalScale={brassNormalScale}
          groupRef={(el) => {
            archRefs.current[i] = el;
          }}
        />
      ))}
    </group>
  );
};
