import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../../world/contracts';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import { createSingularityLensMaterial, createVolumetricBeamMaterial } from '../CosmicShaders';
import { BRUSHED_BRASS_HEX, CulledFloor, buildCleanRingSlabGeometry, createSoftGlowTexture } from './shared';

/** 17F · 卡夫卡 · 城堡迷宫 (Escher/Kafka dark stone castle towers, amber slit windows, inverted stairs) */
export const Floor17KafkaCastle: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const castleSpecs = useMemo(
    () => [
      { a: 2.15, r: 17.5, h: 12.2, w: 3.1, y: -3.2 },
      { a: 2.52, r: 18.2, h: 14.8, w: 3.6, y: -3.5 },
      { a: 2.86, r: 19.6, h: 16.5, w: 3.9, y: -3.8 },
      { a: 3.65, r: 18.4, h: 14.2, w: 3.4, y: -3.6 },
      { a: 4.65, r: 17.2, h: 12.0, w: 3.0, y: -3.4 },
      { a: 5.55, r: 17.8, h: 13.5, w: 3.4, y: -3.8 },
    ],
    []
  );

  return (
    <CulledFloor floorIdx={16}>
      {/* Surreal moonlit slate castle spires with inward-facing glowing amber slit windows */}
      {castleSpecs.map((c, i) => {
        const x = Math.cos(c.a) * c.r;
        const z = Math.sin(c.a) * c.r;
        const inwardYaw = Math.atan2(-x, -z);
        return (
          <group key={`tower-${i}`} position={[x, c.y, z]} rotation={[0, inwardYaw, 0]}>
            <mesh position={[0, c.h * 0.5, 0]}>
              <boxGeometry args={[c.w, c.h, c.w]} />
              <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#767D8E" emissive="#1E2434" emissiveIntensity={0.42} roughness={0.9} />
            </mesh>
            {/* Pointed gothic slate roof */}
            <mesh position={[0, c.h + 2.4, 0]} rotation={[0, Math.PI * 0.25, 0]}>
              <coneGeometry args={[c.w * 0.78, 5.2, 4]} />
              <meshStandardMaterial color="#3A4252" emissive="#121824" emissiveIntensity={0.3} roughness={0.84} />
            </mesh>
            {/* Prominent inward-facing glowing amber slit windows */}
            {[0.46, 0.64, 0.80].map((f, wi) => (
              <mesh key={wi} position={[(wi - 1) * 0.82, c.h * f, c.w * 0.52]}>
                <boxGeometry args={[0.36, 1.55, 0.1]} />
                <meshStandardMaterial color="#FFE6A8" emissive="#FFA83E" emissiveIntensity={1.65} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Impossible Escher/Kafka inverted & floating stone staircases right across center vista */}
      {[2.32, 2.68, 3.85, 5.15].map((a, idx) => (
        <group key={`escher-${idx}`} position={[Math.cos(a) * 14.2, 3.6 + (idx % 2) * 1.4, Math.sin(a) * 14.2]} rotation={[idx % 2 === 0 ? Math.PI : 0, -a, (idx - 1.5) * 0.28]}>
          {[0, 1, 2, 3, 4, 5, 6].map((st) => (
            <mesh key={st} position={[st * 0.68 - 2.0, st * 0.36, 0]}>
              <boxGeometry args={[0.72, 0.2, 1.65]} />
              <meshStandardMaterial map={pbr.travertineAlbedo} color="#D8CFC2" emissive="#2C2A30" emissiveIntensity={0.22} roughness={0.88} />
            </mesh>
          ))}
        </group>
      ))}
    </CulledFloor>
  );
};

/** 18F · 加缪 · 荒诞灯塔 (Blazing Mediterranean noon Sun, cobalt sea, white lighthouse & Sisyphus boulder) */
export const Floor18CamusLighthouse: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const noonBeamMat = useMemo(() => createVolumetricBeamMaterial('#FFF4CC', 0.2, 1.8), []);
  const sunGlow = useMemo(() => createSoftGlowTexture('#FFFFFF', '#FFE49C'), []);

  const lhA = 2.72;
  const rockA = 2.22;
  return (
    <CulledFloor floorIdx={17}>
      {/* Endless shimmering deep-cobalt Mediterranean sea */}
      <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 80, 64]} />
        <meshStandardMaterial color="#12427A" roughness={0.22} metalness={0.35} />
      </mesh>
      {/* Blazing Mediterranean Noon Sun with soft radial additive corona */}
      <group position={[Math.cos(2.58) * 44, 17.5, Math.sin(2.58) * 44]}>
        <sprite scale={[24, 24, 1]}>
          <spriteMaterial map={sunGlow} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </sprite>
        <mesh>
          <sphereGeometry args={[3.2, 32, 28]} />
          <meshBasicMaterial color="#FFFDF5" fog={false} />
        </mesh>
      </group>
      {/* Stark white-washed coastal lighthouse centered cleanly over credenza */}
      <group position={[Math.cos(lhA) * 19.5, -1.6, Math.sin(lhA) * 19.5]}>
        <mesh position={[0, 1.8, 0]}>
          <cylinderGeometry args={[3.2, 4.4, 3.8, 14]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} color="#2F3742" roughness={0.94} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <cylinderGeometry args={[1.38, 1.98, 6.8, 22]} />
          <meshStandardMaterial color="#F7F5F0" roughness={0.86} />
        </mesh>
        <mesh position={[0, 9.8, 0]}>
          <cylinderGeometry args={[1.65, 1.45, 0.35, 22]} />
          <meshStandardMaterial color="#1B2E48" roughness={0.6} metalness={0.5} />
        </mesh>
        <mesh position={[0, 10.6, 0]}>
          <cylinderGeometry args={[0.98, 0.98, 1.35, 16]} />
          <meshStandardMaterial color="#FFF9E0" emissive="#FFDF88" emissiveIntensity={1.55} />
        </mesh>
        <mesh position={[0, 11.65, 0]}>
          <coneGeometry args={[1.32, 1.05, 16]} />
          <meshStandardMaterial color="#1C3D68" roughness={0.58} metalness={0.4} />
        </mesh>
        <mesh position={[0, 10.6, 0]} rotation={[0, 0, Math.PI * 0.5]}>
          <cylinderGeometry args={[0.7, 3.2, 14, 16, 1, true]} />
          <primitive object={noonBeamMat} attach="material" />
        </mesh>
      </group>
      {/* Sisyphus stepped cliff ridge + weathered boulder & tilted bronze sundial gnomon */}
      <group position={[Math.cos(rockA) * 14.8, -1.8, Math.sin(rockA) * 14.8]} rotation={[0, -rockA + Math.PI * 0.5, 0]}>
        <mesh position={[0, 2.2, 0]} rotation={[0, 0, -0.45]}>
          <boxGeometry args={[7.4, 2.4, 3.2]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#C9BEA8" roughness={0.94} />
        </mesh>
        <mesh position={[1.4, 4.45, 0]}>
          <dodecahedronGeometry args={[1.32, 1]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#9C9284" roughness={0.92} />
        </mesh>
      </group>
    </CulledFloor>
  );
};

/** 19F · 卡尔维诺 · 宇宙奇趣 (Event horizon in open void + 3 crystal miniature moons + golden light ribbons) */
export const Floor19CalvinoCosmicomics: React.FC = () => {
  const lensMat = useMemo(() => createSingularityLensMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const moonsRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (Math.abs(18 - pilgrimTelemetry.progressFloors) > 0.85) return;
    const t = state.clock.elapsedTime;
    lensMat.uniforms.uTime.value = t;
    if (moonsRef.current) {
      moonsRef.current.rotation.y += Math.min(delta, 0.05) * 0.1;
    }
  });

  return (
    <CulledFloor floorIdx={18}>
      {/* Compact event horizon + accretion halo cleanly framed in open void (outer ring never grazes upper-left shelves!) */}
      <group position={[-4.2, 4.8, -5.8]} scale={0.72}>
        <mesh>
          <sphereGeometry args={[1.45, 36, 36]} />
          <meshStandardMaterial color="#020306" roughness={0.98} />
        </mesh>
        <mesh rotation={[-Math.PI * 0.34, 0.25, -0.18]}>
          <planeGeometry args={[10.4, 10.4]} />
          <primitive object={lensMat} attach="material" />
        </mesh>
        <mesh rotation={[Math.PI * 0.44, 0.16, 0]}>
          <torusGeometry args={[8.8, 0.085, 14, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} normalMap={pbr.brassNormal} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.88} />
        </mesh>
      </group>

      {/* 3 orbiting translucent crystal miniature moons (Cosmicomics ladder-to-the-moon motif) */}
      <group ref={moonsRef} position={[0, 4.2, 0]}>
        {[
          { a: 2.24, r: 14.8, y: 1.5, s: 1.25 },
          { a: 2.66, r: 13.8, y: 0.35, s: 1.55 },
          { a: 3.55, r: 15.2, y: -0.9, s: 1.15 },
        ].map((m, i) => (
          <group key={i} position={[Math.cos(m.a) * m.r, m.y, Math.sin(m.a) * m.r]}>
            <mesh>
              <sphereGeometry args={[m.s, 28, 24]} />
              <meshStandardMaterial map={pbr.lunarAlbedo} color="#E6EEF8" emissive="#88A4D6" emissiveIntensity={0.36} roughness={0.38} />
            </mesh>
            <mesh rotation={[Math.PI * 0.42, 0.25, 0]}>
              <torusGeometry args={[m.s * 1.48, 0.032, 8, 48]} />
              <meshBasicMaterial color="#E6D2A2" transparent opacity={0.62} />
            </mesh>
            {/* Tiny glowing lantern dome perched on moon (Invisible Cities) */}
            <mesh position={[0, m.s + 0.35, 0]}>
              <sphereGeometry args={[0.26, 12, 10]} />
              <meshStandardMaterial color="#FFE6A8" emissive="#FFB84A" emissiveIntensity={1.65} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Delicate golden spiraling light ribbon arcs */}
      <mesh position={[0, 2.8, 0]} rotation={[0.42, 0.25, 0.14]}>
        <torusGeometry args={[14.8, 0.04, 8, 96]} />
        <meshBasicMaterial color="#F5D692" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 4.6, 0]} rotation={[-0.38, 0.85, -0.22]}>
        <torusGeometry args={[17.2, 0.032, 8, 96]} />
        <meshBasicMaterial color="#C6A8E0" transparent opacity={0.48} />
      </mesh>
    </CulledFloor>
  );
};

/** 20F · 博尔赫斯 · 巴别穹顶 (Borges Infinite Babel Sanctuary Dome — preserved 9.4/10 flagship) */
export const Floor20BorgesSanctuary: React.FC = () => {
  const domeModel = useEnhancedGLTF(FORMA_MODEL_PATHS.sanctuaryDome);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const wedgeNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);
  const coneMatOuter = useMemo(() => createVolumetricBeamMaterial('#FFF9EC', 0.085, 2.5), []);
  const coneMatInner = useMemo(() => createVolumetricBeamMaterial('#FFFFFF', 0.115, 2.2), []);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const slopeAngle = useMemo(() => Math.atan2(0.15, 0.33), []);

  const instArchRef = useRef<THREE.InstancedMesh>(null);
  const instMullionRef = useRef<THREE.InstancedMesh>(null);
  const instExtColsRef = useRef<THREE.InstancedMesh>(null);
  const instCoffersRef = useRef<THREE.InstancedMesh>(null);
  const instCodexCoverRef = useRef<THREE.InstancedMesh>(null);
  const instCodexPagesRef = useRef<THREE.InstancedMesh>(null);

  const windowSkyShaderArgs = useMemo(
    () => ({
      uniforms: {
        uBottom: { value: new THREE.Color('#FFF0D4') },
        uMid: { value: new THREE.Color('#FFF8EC') },
        uTop: { value: new THREE.Color('#DAE8F6') },
      },
      vertexShader: /* glsl */ `
        varying float vY;
        void main() {
          vY = uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBottom;
        uniform vec3 uMid;
        uniform vec3 uTop;
        varying float vY;
        void main() {
          vec3 col = mix(mix(uBottom, uMid, smoothstep(0.02, 0.45, vY)), uTop, smoothstep(0.45, 0.96, vY));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      fog: false,
    }),
    []
  );

  const {
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
    coverWingGeo,
    openPagesGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
  } = useMemo(() => {
    const cleanNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

    const archOuter = new THREE.Shape();
    archOuter.moveTo(-0.78, 0);
    archOuter.lineTo(0.78, 0);
    archOuter.lineTo(0.78, 1.56);
    archOuter.absarc(0, 1.56, 0.78, 0, Math.PI, false);
    archOuter.closePath();
    const archHole = new THREE.Path();
    archHole.moveTo(-0.64, 0.02);
    archHole.lineTo(-0.64, 1.56);
    archHole.absarc(0, 1.56, 0.64, Math.PI, 0, true);
    archHole.lineTo(0.64, 0.02);
    archHole.closePath();
    archOuter.holes.push(archHole);
    const aSurroundGeo = new THREE.ExtrudeGeometry(archOuter, {
      depth: 0.22,
      curveSegments: 28,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    aSurroundGeo.translate(0, 0, -0.11);

    const mParts: THREE.BufferGeometry[] = [
      cleanNonIdx(new THREE.BoxGeometry(0.024, 2.18, 0.026).translate(0, 1.11, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.026, 0.028).translate(0, 1.56, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.022, 0.024).translate(0, 0.8, 0)),
    ];
    for (const mx of [-0.32, 0.32]) {
      mParts.push(cleanNonIdx(new THREE.BoxGeometry(0.022, 1.98, 0.024).translate(mx, 1.0, 0)));
    }
    const wMullionGeo = mergeGeometries(mParts)!;

    const paintGeo = (g: THREE.BufferGeometry, hex: string) => {
      const ni = cleanNonIdx(g);
      const col = new THREE.Color(hex);
      const arr = new Float32Array(ni.attributes.position.count * 3);
      for (let i = 0; i < ni.attributes.position.count; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return ni;
    };
    const cofOuter = new THREE.Shape();
    cofOuter.moveTo(-0.88, -0.58);
    cofOuter.lineTo(0.88, -0.58);
    cofOuter.lineTo(0.88, 0.58);
    cofOuter.lineTo(-0.88, 0.58);
    cofOuter.closePath();
    const cofHole = new THREE.Path();
    cofHole.moveTo(-0.66, -0.38);
    cofHole.lineTo(-0.66, 0.38);
    cofHole.lineTo(0.66, 0.38);
    cofHole.lineTo(0.66, -0.38);
    cofHole.closePath();
    cofOuter.holes.push(cofHole);
    const outerRim = new THREE.ExtrudeGeometry(cofOuter, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    outerRim.translate(0, 0, -0.028);

    const cofInner = new THREE.Shape();
    cofInner.moveTo(-0.67, -0.39);
    cofInner.lineTo(0.67, -0.39);
    cofInner.lineTo(0.67, 0.39);
    cofInner.lineTo(-0.67, 0.39);
    cofInner.closePath();
    const cofInnerHole = new THREE.Path();
    cofInnerHole.moveTo(-0.5, -0.25);
    cofInnerHole.lineTo(-0.5, 0.25);
    cofInnerHole.lineTo(0.5, 0.25);
    cofInnerHole.lineTo(0.5, -0.25);
    cofInnerHole.closePath();
    cofInner.holes.push(cofInnerHole);
    const innerStep = new THREE.ExtrudeGeometry(cofInner, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    innerStep.translate(0, 0, -0.024);

    const recessBack = new THREE.BoxGeometry(1.06, 0.54, 0.01);
    recessBack.translate(0, 0, -0.02);
    const cFrameGeo = mergeGeometries([
      paintGeo(outerRim, '#F4F0E8'),
      paintGeo(innerStep, '#D3CBBC'),
      paintGeo(recessBack, '#BBB2A1'),
    ])!;

    return {
      archSurroundGeo: aSurroundGeo,
      windowMullionGeo: wMullionGeo,
      extEntablatureGeo: buildCleanRingSlabGeometry(10.85, 11.75, 0.42, 0.04, 0, Math.PI * 2, 64, 0.14),
      extVerandaGeo: buildCleanRingSlabGeometry(10.45, 12.15, 0.38, 0.03, 0, Math.PI * 2, 64, 0.12),
      cofferFrameGeo: cFrameGeo,
      coverWingGeo: new THREE.BoxGeometry(0.284, 0.014, 0.208),
      openPagesGeo: new THREE.BoxGeometry(0.252, 0.028, 0.36),
      instCodexCoverGeo: new THREE.BoxGeometry(0.27, 0.048, 0.34),
      instCodexPagesGeo: new THREE.BoxGeometry(0.24, 0.03, 0.31),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (instArchRef.current && instMullionRef.current && instExtColsRef.current) {
      for (let i = 0; i < 16; i++) {
        const ang = ((i + 0.5) / 16) * Math.PI * 2;
        const ax = Math.cos(ang) * 9.86;
        const az = Math.sin(ang) * 9.86;
        dummy.position.set(ax, 1.63, az);
        dummy.rotation.set(0, Math.atan2(-ax, -az), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instArchRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(ang) * 10.05, 1.63, Math.sin(ang) * 10.05);
        dummy.updateMatrix();
        instMullionRef.current.setMatrixAt(i, dummy.matrix);

        const cAng = (i / 16) * Math.PI * 2;
        dummy.position.set(Math.cos(cAng) * 11.25, 2.75, Math.sin(cAng) * 11.25);
        dummy.rotation.set(0, -cAng, 0);
        dummy.updateMatrix();
        instExtColsRef.current.setMatrixAt(i, dummy.matrix);
      }
      instArchRef.current.instanceMatrix.needsUpdate = true;
      instMullionRef.current.instanceMatrix.needsUpdate = true;
      instExtColsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCoffersRef.current) {
      const tiers = [
        { r: 9.64, y: 6.13, tilt: 0.24, sx: 1.78, sy: 0.52 },
        { r: 9.02, y: 7.05, tilt: 0.44, sx: 1.62, sy: 0.58 },
        { r: 7.95, y: 7.96, tilt: 0.64, sx: 1.4, sy: 0.62 },
        { r: 5.36, y: 8.78, tilt: 0.78, sx: 0.9, sy: 0.5 },
      ];
      let cIdx = 0;
      for (const tier of tiers) {
        for (let i = 0; i < 16; i++) {
          const ang = ((i + 0.5) / 16) * Math.PI * 2;
          dummy.position.set(Math.cos(ang) * tier.r, tier.y, Math.sin(ang) * tier.r);
          const dir = new THREE.Vector3(-Math.cos(ang) * Math.cos(tier.tilt), -Math.sin(tier.tilt), -Math.sin(ang) * Math.cos(tier.tilt)).normalize();
          const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();
          const localUp = new THREE.Vector3().crossVectors(dir, tangent).normalize();
          dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, localUp, dir));
          if (localUp.y < 0) dummy.rotateZ(Math.PI);
          dummy.scale.set(tier.sx, tier.sy, 1);
          dummy.updateMatrix();
          instCoffersRef.current.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      instCoffersRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCodexCoverRef.current && instCodexPagesRef.current) {
      const palette = [
        new THREE.Color('#B8AF9E'),
        new THREE.Color('#9A8E7A'),
        new THREE.Color('#7D887E'),
        new THREE.Color('#8B7A6E'),
        new THREE.Color('#C7BBA5'),
      ];
      for (let i = 0; i < 27; i++) {
        const ang = (i / 27) * Math.PI * 2;
        const px = Math.cos(ang) * 5.8;
        const pz = -Math.sin(ang) * 5.8;
        dummy.position.set(px, 1.15, pz);
        dummy.rotation.set(0, ang, slopeAngle * 0.42);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instCodexCoverRef.current.setMatrixAt(i, dummy.matrix);
        instCodexCoverRef.current.setColorAt(i, palette[i % palette.length]);
        instCodexPagesRef.current.setMatrixAt(i, dummy.matrix);
      }
      instCodexCoverRef.current.instanceMatrix.needsUpdate = true;
      instCodexPagesRef.current.instanceMatrix.needsUpdate = true;
      if (instCodexCoverRef.current.instanceColor) instCodexCoverRef.current.instanceColor.needsUpdate = true;
    }
  }, [slopeAngle]);

  return (
    <CulledFloor floorIdx={19} minFloorFloat={18.65}>
      <primitive object={spotTarget} position={[0, 0.42, 0]} />
      <spotLight
        position={[0.65, 10.6, 0.5]}
        target={spotTarget}
        intensity={44}
        angle={0.48}
        penumbra={0.68}
        distance={30}
        decay={1.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.028}
        color="#FFEED6"
      />
      <pointLight position={[0, 2.0, 0]} intensity={4.2} distance={26} decay={1.4} color="#FFF5E4" />
      <primitive object={domeModel} />

      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[12.5, 12.5, 6.2, 48, 1, true]} />
        <shaderMaterial args={[windowSkyShaderArgs]} />
      </mesh>

      <group position={[0, 1.5, 0.01]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, 0, 0.27]} scale={1.55}>
          <mesh geometry={coverWingGeo} position={[0, 0.01, -0.108]} rotation={[0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={coverWingGeo} position={[0, 0.01, 0.108]} rotation={[-0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={openPagesGeo} position={[0, 0.028, 0]}>
            <meshStandardMaterial map={pbr.printedPageAlbedo} color="#E6DAC2" roughness={0.92} />
          </mesh>
        </group>
      </group>

      <mesh position={[0, 9.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.45, 3.35, 64]} />
        <meshBasicMaterial color="#FFF6E5" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <instancedMesh ref={instArchRef} args={[archSurroundGeo, undefined, 16]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={wedgeNormalScale} color="#EFEAE0" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instMullionRef} args={[windowMullionGeo, undefined, 16]}>
        <meshStandardMaterial color="#7C7060" roughness={0.52} metalness={0.58} />
      </instancedMesh>
      <instancedMesh ref={instExtColsRef} args={[undefined, undefined, 16]}>
        <cylinderGeometry args={[0.34, 0.42, 4.7, 20]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EAE3D5" roughness={0.88} />
      </instancedMesh>
      <mesh geometry={extEntablatureGeo} position={[0, 5.35, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#EFEAE0" roughness={0.88} />
      </mesh>
      <mesh geometry={extVerandaGeo} position={[0, 0.42, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#E5DDD0" roughness={0.9} />
      </mesh>
      <instancedMesh ref={instCoffersRef} args={[cofferFrameGeo, undefined, 64]} receiveShadow>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={new THREE.Vector2(0.18, 0.18)} color="#FFFFFF" vertexColors roughness={0.9} />
      </instancedMesh>
      <group position={[0.45, 5.4, 0.35]} rotation={[0.12, 0, -0.14]}>
        <mesh>
          <cylinderGeometry args={[2.1, 3.3, 8.4, 36, 1, true]} />
          <primitive object={coneMatOuter} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.1, 1.95, 8.4, 28, 1, true]} />
          <primitive object={coneMatInner} attach="material" />
        </mesh>
      </group>
      <instancedMesh ref={instCodexCoverRef} args={[instCodexCoverGeo, undefined, 27]}>
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instCodexPagesRef} args={[instCodexPagesGeo, undefined, 27]}>
        <meshStandardMaterial color="#F3EDE0" roughness={0.88} />
      </instancedMesh>
    </CulledFloor>
  );
};
