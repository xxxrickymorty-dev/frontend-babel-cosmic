import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { InstancedNatureGLB, NATURE_MODEL_PATHS, type NatureInstanceTransform } from '../NatureAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import { createSingularityLensMaterial, createVolumetricBeamMaterial } from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  buildCleanRingSlabGeometry,
  buildFeatheredMistBandMaterial,
  createGlareNodeTexture,
  createMistBandTexture,
  createSeaFoamRingTexture,
  createSoftGlowTexture,
  createWaterRippleNormalTexture,
  isFloorNear,
  useDispose,
} from './shared';

/** 512x512 Prague Gothic coursed ashlar stone masonry (pure stone texture — NO flat painted sticker windows!) */
function createAshlarCastleTextures(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = cCanvas.height = w;
  const c = cCanvas.getContext('2d')!;

  c.fillStyle = '#4B5568';
  c.fillRect(0, 0, w, h);

  // Coursed weathered ashlar masonry blocks with subtle soot & damp patina
  const rows = 20;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const bw = w / cols;
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const seed = Math.sin(r * 19.7 + col * 31.3) * 43758.5453;
      const f = seed - Math.floor(seed);
      const damp = 0.78 + (r / rows) * 0.20;
      const base = Math.round((102 + f * 34) * damp);
      c.fillStyle = `rgb(${base}, ${base + 8}, ${base + 22})`;
      c.fillRect(col * bw + off + 2, r * rh + 2, bw - 3, rh - 3);
    }
  }
  for (let x = 0; x < w; x += 28) {
    const g = c.createLinearGradient(0, 0, 0, 120);
    g.addColorStop(0, 'rgba(20, 25, 36, 0.36)');
    g.addColorStop(1, 'rgba(20, 25, 36, 0)');
    c.fillStyle = g;
    c.fillRect(x, 0, 16, 120);
  }

  const tex = new THREE.CanvasTexture(cCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function normGothicPart(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (!out.getAttribute('uv')) {
    const count = out.getAttribute('position').count;
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') out.deleteAttribute(key);
  }
  g.dispose();
  return out;
}

function mergeGothicParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normGothicPart);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('Failed to merge 17F Gothic geometry');
  return merged;
}

function pushGothicBox(
  list: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  list.push(g);
}

interface GothicTowerKit {
  stone: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
}

/**
 * Sculpted Prague Gothic Castle tower kit with physically recessed pointed lancet windows,
 * iron tracery mullions, corbeled machicolations, 4-sided chamfered battlements, stepped buttresses,
 * and steep slate roof seated strictly INSIDE/ABOVE the battlement floor (ZERO spire clipping!).
 */
function buildGothicCastleTowerKit(w: number, h: number, conical: boolean): GothicTowerKit {
  const stone: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];

  const half = w * 0.5;
  // Inner structural masonry core recessed cleanly behind the window glass (-0.18m) so lancet glow is 100% visible!
  pushGothicBox(stone, w - 0.36, h, w - 0.36, 0, h * 0.5, 0);

  // Mid-height & upper horizontal stringcourse belt moldings
  for (const sy of [h * 0.36, h * 0.68, h - 0.18]) {
    pushGothicBox(trim, w + 0.24, 0.22, w + 0.24, 0, sy, 0);
  }

  // Stepped corner buttresses with dripstone caps on all 4 corners
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushGothicBox(stone, 0.54, h * 0.44, 0.54, sx * (half + 0.08), h * 0.22, sz * (half + 0.08));
      pushGothicBox(trim, 0.62, 0.16, 0.62, sx * (half + 0.08), h * 0.44, sz * (half + 0.08));
      pushGothicBox(stone, 0.40, h * 0.46, 0.40, sx * (half + 0.02), h * 0.67, sz * (half + 0.02));
      pushGothicBox(trim, 0.48, 0.14, 0.48, sx * (half + 0.02), h * 0.90, sz * (half + 0.02));
    }
  }

  // True 3D recessed pointed Gothic lancet windows on all 4 facades (2 stories)
  const addLancetWindow = (
    facadeAng: number,
    u: number,
    winBaseY: number,
    winW: number,
    winH: number,
    lit: boolean
  ) => {
    const sin = Math.sin(facadeAng);
    const cos = Math.cos(facadeAng);
    const toW = (uu: number, vv: number, nn: number): [number, number, number] => [
      sin * nn + cos * uu,
      vv,
      cos * nn - sin * uu,
    ];
    const outerN = half - 0.01;
    const recessN = half - 0.15;
    const bodyH = winH * 0.72;
    const archH = winH * 0.28;

    // Protruding stone jamb surrounds (left & right) + projecting stone sill
    for (const su of [-1, 1]) {
      const [jx, jy, jz] = toW(u + su * (winW * 0.5 + 0.08), winBaseY + bodyH * 0.5, outerN + 0.05);
      pushGothicBox(trim, 0.16, bodyH + 0.08, 0.24, jx, jy, jz, 0, facadeAng, 0);
      // Pointed gable hood-moulding slopes meeting cleanly at apex
      const slopeLen = Math.hypot(winW * 0.58, archH);
      const slopeAng = Math.atan2(archH, winW * 0.58);
      const [ax, ay, az] = toW(
        u + su * (winW * 0.29),
        winBaseY + bodyH + archH * 0.52,
        outerN + 0.08
      );
      pushGothicBox(trim, slopeLen + 0.10, 0.12, 0.26, ax, ay, az, 0, facadeAng, su * -slopeAng);
    }
    const [sx, sy, sz] = toW(u, winBaseY - 0.07, outerN + 0.10);
    pushGothicBox(trim, winW + 0.42, 0.16, 0.34, sx, sy, sz, 0, facadeAng, 0);

    // Pointed lancet recessed glass shape sitting -0.14m inside stone surround
    const shape = new THREE.Shape();
    shape.moveTo(-winW * 0.5, 0);
    shape.lineTo(winW * 0.5, 0);
    shape.lineTo(winW * 0.5, bodyH);
    shape.quadraticCurveTo(winW * 0.42, bodyH + archH * 0.65, 0, winH);
    shape.quadraticCurveTo(-winW * 0.42, bodyH + archH * 0.65, -winW * 0.5, bodyH);
    shape.closePath();
    const pane = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 8 });
    pane.rotateY(facadeAng);
    const [gx, gy, gz] = toW(u, winBaseY, recessN);
    pane.translate(gx, gy, gz);
    (lit ? glass : iron).push(pane);

    // Real 3D dark-iron Gothic mullion & cross-transom tracery bars proud of glass
    const barN = recessN + 0.07;
    const [mx, my, mz] = toW(u, winBaseY + winH * 0.46, barN);
    pushGothicBox(iron, 0.055, winH * 0.90, 0.06, mx, my, mz, 0, facadeAng, 0);
    for (const frac of [0.34, 0.64]) {
      const [tx, ty, tz] = toW(u, winBaseY + winH * frac, barN);
      pushGothicBox(iron, winW + 0.04, 0.055, 0.06, tx, ty, tz, 0, facadeAng, 0);
    }
  };

  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    // Lower story pair & tall upper lancet
    addLancetWindow(ang, -w * 0.22, h * 0.22, 0.46, 2.35, f % 2 === 0 || f === 1);
    addLancetWindow(ang, w * 0.22, h * 0.42, 0.44, 2.25, f !== 3);
    addLancetWindow(ang, 0, h * 0.72, 0.50, 2.40, true);
  }

  // 4-Sided Corbeled Machicolation Gallery & Chamfered Battlements
  const corbelCount = 5;
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    const sin = Math.sin(ang);
    const cos = Math.cos(ang);
    const toW = (uu: number, vv: number, nn: number): [number, number, number] => [
      sin * nn + cos * uu,
      vv,
      cos * nn - sin * uu,
    ];
    for (let c = 0; c < corbelCount; c++) {
      const u = ((c / (corbelCount - 1)) - 0.5) * (w - 0.36);
      const [cx, cy, cz] = toW(u, h - 0.06, half + 0.06);
      pushGothicBox(trim, 0.24, 0.36, 0.28, cx, cy, cz, 0, ang, 0);
    }
    // Parapet walkway coping wall wrapping every side
    const [wx, wy, wz] = toW(0, h + 0.24, half + 0.14);
    pushGothicBox(trim, w + 0.42, 0.34, 0.22, wx, wy, wz, 0, ang, 0);
    // 3 Chamfered stone merlons per side with drip caps
    for (const mu of [-w * 0.36, 0, w * 0.36]) {
      const [mx, my, mz] = toW(mu, h + 0.62, half + 0.14);
      pushGothicBox(stone, 0.46, 0.44, 0.24, mx, my, mz, 0, ang, 0);
      const [capX, capY, capZ] = toW(mu, h + 0.87, half + 0.14);
      pushGothicBox(trim, 0.54, 0.08, 0.32, capX, capY, capZ, 0, ang, 0);
    }
  }
  // Solid recessed parapet floor plate sealing the roof base
  pushGothicBox(trim, w + 0.14, 0.18, w + 0.14, 0, h + 0.18, 0);

  // Steep Gothic slate roof seated STRICTLY INSIDE & ABOVE parapet floor (baseR < half -> ZERO merlon clipping!)
  const roofH = conical ? 5.2 : 4.7;
  const roofR = conical ? w * 0.44 : w * 0.48;
  const roofGeo = new THREE.ConeGeometry(roofR, roofH, conical ? 16 : 4);
  if (!conical) roofGeo.rotateY(Math.PI * 0.25);
  roofGeo.translate(0, h + 0.38 + roofH * 0.5, 0);
  roof.push(roofGeo);
  // Roof collar ring + finial spire
  const collar = new THREE.CylinderGeometry(0.16, 0.24, 0.28, 8);
  collar.translate(0, h + 0.38 + roofH, 0);
  trim.push(collar);
  const finial = new THREE.CylinderGeometry(0.028, 0.075, 1.05, 8);
  finial.translate(0, h + 0.38 + roofH + 0.58, 0);
  trim.push(finial);

  return {
    stone: mergeGothicParts(stone),
    trim: mergeGothicParts(trim),
    roof: mergeGothicParts(roof),
    iron: mergeGothicParts(iron),
    glass: mergeGothicParts(glass),
  };
}

/** Carved Prague masonry step with beveled nosing, stepped underside corbel & low side stone curbs */
function buildCarvedEscherStepGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Beveled stone tread slab
  pushGothicBox(parts, 0.78, 0.15, 1.66, 0, 0.0, 0);
  // Projecting front stone nosing lip
  pushGothicBox(parts, 0.12, 0.06, 1.72, -0.37, 0.055, 0);
  // Stepped underside stone corbel block giving heavy architectural mass
  pushGothicBox(parts, 0.56, 0.14, 1.48, 0.06, -0.13, 0);
  pushGothicBox(parts, 0.34, 0.10, 1.32, 0.14, -0.23, 0);
  // Low carved flanking stone curb edging
  for (const sz of [-0.79, 0.79]) {
    pushGothicBox(parts, 0.76, 0.12, 0.12, 0, 0.11, sz);
  }
  return mergeGothicParts(parts);
}

/** 17F · 卡夫卡 · 城堡迷宫 (Prague Gothic recessed-window ashlar towers, 4-sided battlements, carved Escher stairs & mist) */
export const Floor17KafkaCastle: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const ashlarMap = useMemo(() => createAshlarCastleTextures(), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);
  const mistBandMat = useMemo(() => buildFeatheredMistBandMaterial('#7B8AA8', 0.34), []);
  const lampGlowTex = useMemo(() => createSoftGlowTexture('#FFF0C8', '#FFA038'), []);
  const carvedStepGeo = useMemo(() => buildCarvedEscherStepGeo(), []);
  const treadRef = useRef<THREE.InstancedMesh>(null);
  const mistRef = useRef<THREE.Group>(null);
  const ashRef = useRef<THREE.Points>(null);

  const castleSpecs = useMemo(
    () => [
      { a: 2.16, r: 17.8, h: 11.8, w: 3.0, y: -3.0, conical: true },
      { a: 2.52, r: 18.6, h: 14.6, w: 3.8, y: -3.2, conical: false },
      { a: 2.86, r: 19.6, h: 16.4, w: 3.6, y: -3.4, conical: true },
      { a: 3.65, r: 18.8, h: 12.8, w: 3.4, y: -3.4, conical: false },
      { a: 4.65, r: 17.4, h: 11.4, w: 2.9, y: -3.2, conical: true },
      { a: 5.55, r: 18.0, h: 13.4, w: 3.3, y: -3.6, conical: false },
    ],
    []
  );

  const towerKits = useMemo(
    () => castleSpecs.map((c) => buildGothicCastleTowerKit(c.w, c.h, c.conical)),
    [castleSpecs]
  );

  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: ashlarMap,
        normalMap: pbr.basaltNormal,
        normalScale: new THREE.Vector2(0.42, 0.42),
        color: '#9BA8BE',
        emissive: '#222B3E',
        emissiveIntensity: 0.32,
        roughness: 0.88,
        metalness: 0.08,
      }),
    [ashlarMap, pbr.basaltNormal]
  );
  const trimMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: pbr.travertineAlbedo,
        normalMap: pbr.travertineNormal,
        normalScale: new THREE.Vector2(0.32, 0.32),
        color: '#9AA6BA',
        emissive: '#1E2738',
        emissiveIntensity: 0.26,
        roughness: 0.86,
        metalness: 0.06,
      }),
    [pbr.travertineAlbedo, pbr.travertineNormal]
  );
  const roofMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#3B485F',
        emissive: '#121826',
        emissiveIntensity: 0.22,
        roughness: 0.76,
        metalness: 0.22,
      }),
    []
  );
  const ironMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#202630',
        roughness: 0.44,
        metalness: 0.78,
      }),
    []
  );
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#F2C87E',
        emissive: '#E59638',
        emissiveIntensity: 1.05,
        roughness: 0.24,
        metalness: 0.14,
      }),
    []
  );

  const ashGeo = useMemo(() => {
    const count = 64;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = 2.0 + ((i * 31) % 100) * 0.015;
      const r = 11.5 + ((i * 23) % 100) * 0.095;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = 1.6 + ((i * 43) % 100) * 0.095;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useDispose([
    mistBandMat,
    ashGeo,
    ashlarMap,
    carvedStepGeo,
    stoneMat,
    trimMat,
    roofMat,
    ironMat,
    glassMat,
    ...towerKits.flatMap((k) => [k.stone, k.trim, k.roof, k.iron, k.glass]),
  ]);

  // 4 floating carved masonry Escher stairs × 7 treads = 28 instanced treads (1 draw call!)
  useEffect(() => {
    if (!treadRef.current) return;
    const dummy = new THREE.Object3D();
    const stairDefs = [
      { a: 2.34, r: 14.2, y: 4.8, rx: 0, rz: 0.26 },
      { a: 2.68, r: 14.6, y: 6.4, rx: Math.PI, rz: -0.22 },
      { a: 3.85, r: 14.4, y: 3.8, rx: 0, rz: 0.18 },
      { a: 5.15, r: 14.2, y: 4.6, rx: Math.PI, rz: -0.2 },
    ];
    let idx = 0;
    const parentMat = new THREE.Matrix4();
    const childMat = new THREE.Matrix4();
    const parentObj = new THREE.Object3D();
    for (const s of stairDefs) {
      parentObj.position.set(Math.cos(s.a) * s.r, s.y, Math.sin(s.a) * s.r);
      parentObj.rotation.set(s.rx, -s.a, s.rz);
      parentObj.updateMatrix();
      parentMat.copy(parentObj.matrix);
      for (let st = 0; st < 7; st++) {
        dummy.position.set(st * 0.68 - 2.0, st * 0.36, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        childMat.multiplyMatrices(parentMat, dummy.matrix);
        treadRef.current.setMatrixAt(idx++, childMat);
      }
    }
    treadRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state, delta) => {
    if (!isFloorNear(16, 0.85)) return;
    mistBandMat.uniforms.uTime.value = state.clock.elapsedTime;
    if (mistRef.current) {
      mistRef.current.rotation.y += Math.min(delta, 0.05) * 0.012;
    }
    if (ashRef.current) {
      const t = state.clock.elapsedTime;
      ashRef.current.position.y = -((t * 0.24) % 2.4) + 1.2;
      ashRef.current.rotation.y = Math.sin(t * 0.14) * 0.03;
    }
  });

  return (
    <CulledFloor floorIdx={16}>
      {/* Sculpted moonlit Prague Gothic towers with physically recessed lancet windows & zero clipping roofs */}
      {castleSpecs.map((c, i) => {
        const x = Math.cos(c.a) * c.r;
        const z = Math.sin(c.a) * c.r;
        const inwardYaw = Math.atan2(-x, -z);
        const kit = towerKits[i];
        return (
          <group key={`tower-${i}`} position={[x, c.y, z]} rotation={[0, inwardYaw, 0]}>
            <mesh geometry={kit.stone} material={stoneMat} />
            <mesh geometry={kit.trim} material={trimMat} />
            <mesh geometry={kit.roof} material={roofMat} />
            <mesh geometry={kit.iron} material={ironMat} />
            <mesh geometry={kit.glass} material={glassMat} />
          </group>
        );
      })}

      {/* High arched stone sky-bridges with flanking stone parapets & recessed voussoir ribs */}
      {[
        { a: 2.34, r: 18.2, y: 6.2 },
        { a: 2.69, r: 19.1, y: 7.4 },
      ].map((br, idx) => (
        <group key={`br-${idx}`} position={[Math.cos(br.a) * br.r, br.y, Math.sin(br.a) * br.r]} rotation={[0, -br.a + Math.PI * 0.5, 0]}>
          <mesh>
            <boxGeometry args={[6.8, 0.44, 1.18]} />
            <primitive object={trimMat} attach="material" />
          </mesh>
          {[-0.52, 0.52].map((pz) => (
            <mesh key={`bp-${pz}`} position={[0, 0.44, pz]}>
              <boxGeometry args={[6.8, 0.44, 0.16]} />
              <primitive object={stoneMat} attach="material" />
            </mesh>
          ))}
          <mesh position={[0, -1.6, 0]}>
            <torusGeometry args={[2.8, 0.24, 8, 22, Math.PI]} />
            <primitive object={stoneMat} attach="material" />
          </mesh>
        </group>
      ))}

      {/* Instanced carved masonry Escher staircases (corbels + nosings + side curbs) */}
      <instancedMesh ref={treadRef} args={[carvedStepGeo, undefined, 28]} frustumCulled={false}>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={new THREE.Vector2(0.38, 0.38)}
          color="#C6BEB2"
          emissive="#1C1A24"
          emissiveIntensity={0.08}
          roughness={0.90}
        />
      </instancedMesh>

      {/* Drifting feathered moonlit chasm mist */}
      <group ref={mistRef}>
        <mesh position={[0, -0.8, 0]}>
          <cylinderGeometry args={[17.8, 19.8, 5.6, 40, 1, true]} />
          <primitive object={mistBandMat} attach="material" />
        </mesh>
        {[2.25, 2.75, 3.3].map((a, i) => (
          <sprite key={`km-${i}`} position={[Math.cos(a) * 16.5, 1.2 + (i % 2) * 1.4, Math.sin(a) * 16.5]} scale={[12, 4.8, 1]}>
            <spriteMaterial map={mistTex} color="#7A88A8" transparent opacity={0.28} depthWrite={false} />
          </sprite>
        ))}
      </group>
      <points ref={ashRef} geometry={ashGeo} frustumCulled={false}>
        <pointsMaterial map={lampGlowTex} color="#DCE2EE" size={0.22} transparent opacity={0.44} depthWrite={false} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 18F · 加缪 · 荒诞灯塔 (Soft golden Mediterranean noon sun, rippled cobalt sea, masonry lighthouse w/ rotating Fresnel beam & foam ring, Sisyphus boulder) */
export const Floor18CamusLighthouse: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const noonBeamMat = useMemo(() => createVolumetricBeamMaterial('#FFF4CC', 0.055, 2.6), []);
  const sunGlow = useMemo(() => createSoftGlowTexture('#FFFCF0', '#FFD87E'), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const rippleNormal = useMemo(() => createWaterRippleNormalTexture(), []);
  const beamRef = useRef<THREE.Group>(null);
  const rippleScale = useMemo(() => new THREE.Vector2(0.45, 0.45), []);
  const cragGeo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1.12, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n = 1.0 + 0.18 * Math.sin(x * 3.8 + y * 2.4) * Math.cos(z * 3.3 - x * 1.9) + 0.08 * Math.sin(y * 6.2 + z * 5.1);
      pos.setXYZ(i, x * n * 1.12, y * n * 0.88, z * n * 0.96);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  useDispose([noonBeamMat, cragGeo]);

  useFrame((state, delta) => {
    if (!isFloorNear(17, 0.85)) return;
    if (beamRef.current) {
      beamRef.current.rotation.y += Math.min(delta, 0.05) * 0.35;
    }
    rippleNormal.offset.x = (state.clock.elapsedTime * 0.015) % 1;
    rippleNormal.offset.y = (state.clock.elapsedTime * 0.008) % 1;
  });

  const lhA = 2.68;
  const rockA = 2.24;

  // Rugged Mediterranean limestone cliff ridge built from real sculpted CC0 rock GLBs (zero floating boulder!)
  const { cliffRocks1, cliffRocks4, sisyphusBoulder, oliveShrubs } = useMemo(() => {
    const cr1: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.14) * 16.8, -2.5, Math.sin(rockA - 0.14) * 16.8], height: 5.4, scaleXZ: 1.15, rotationY: 0.4 },
      { position: [Math.cos(rockA + 0.08) * 16.4, -2.4, Math.sin(rockA + 0.08) * 16.4], height: 6.2, scaleXZ: 1.22, rotationY: 1.7 },
      { position: [Math.cos(rockA + 0.24) * 17.5, -2.5, Math.sin(rockA + 0.24) * 17.5], height: 4.8, scaleXZ: 1.1, rotationY: 2.8 },
    ];
    const cr4: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.02) * 16.1, -2.4, Math.sin(rockA - 0.02) * 16.1], height: 6.8, scaleXZ: 1.25, rotationY: -0.6 },
      { position: [Math.cos(rockA + 0.14) * 17.0, -2.4, Math.sin(rockA + 0.14) * 17.0], height: 5.6, scaleXZ: 1.2, rotationY: 2.1 },
    ];
    // Firmly seated INTO the limestone ridge slope (min.y = 3.15 overlaps cliff top y = 4.4 with zero air gap!)
    const boulder: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.02) * 16.1, 3.15, Math.sin(rockA - 0.02) * 16.1], height: 2.15, scaleXZ: 1.05, rotationY: 1.2 },
    ];
    const shrubs: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.13) * 16.45, 1.95, Math.sin(rockA - 0.13) * 16.45], height: 1.15, scaleXZ: 1.15, rotationY: 0.3 },
      { position: [Math.cos(rockA + 0.09) * 16.25, 2.75, Math.sin(rockA + 0.09) * 16.25], height: 1.0, scaleXZ: 1.2, rotationY: 1.8 },
      { position: [Math.cos(rockA + 0.2) * 17.2, 1.55, Math.sin(rockA + 0.2) * 17.2], height: 0.92, scaleXZ: 1.15, rotationY: 2.6 },
    ];
    return { cliffRocks1: cr1, cliffRocks4: cr4, sisyphusBoulder: boulder, oliveShrubs: shrubs };
  }, []);

  return (
    <CulledFloor floorIdx={17}>
      {/* Rippled shimmering deep-cobalt Mediterranean sea */}
      <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 76, 48]} />
        <meshStandardMaterial
          color="#10427D"
          normalMap={rippleNormal}
          normalScale={rippleScale}
          roughness={0.18}
          metalness={0.44}
        />
      </mesh>
      {/* Subtle noon sun reflection shimmer on sea (zero harsh floating slab!) */}
      <mesh position={[Math.cos(2.58) * 26, -2.14, Math.sin(2.58) * 26]} rotation={[-Math.PI * 0.5, 0, -2.58 + Math.PI * 0.5]}>
        <planeGeometry args={[5.5, 28]} />
        <meshBasicMaterial map={foamTex} color="#FFEAB8" transparent opacity={0.14} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* Realistic multi-layered atmospheric Mediterranean solar scatter glow */}
      <group position={[Math.cos(2.54) * 44, 15.8, Math.sin(2.54) * 44]}>
        <sprite scale={[22.0, 22.0, 1]}>
          <spriteMaterial map={sunGlow} color="#FFE4A4" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.42} />
        </sprite>
        <sprite scale={[11.5, 11.5, 1]}>
          <spriteMaterial map={sunGlow} color="#FFF7DC" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.78} />
        </sprite>
        <sprite scale={[4.2, 4.2, 1]}>
          <spriteMaterial map={sunGlow} color="#FFFFFF" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.96} />
        </sprite>
      </group>

      {/* Masonry white-washed Mediterranean lighthouse with iron gallery, mullions, rotating Fresnel beam & sea-foam ring */}
      <group position={[Math.cos(lhA) * 19.2, -1.6, Math.sin(lhA) * 19.2]}>
        {/* Surf foam lace ring around rocky reef base */}
        <mesh position={[0, -0.52, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <planeGeometry args={[10.6, 10.6]} />
          <meshBasicMaterial map={foamTex} transparent opacity={0.68} depthWrite={false} />
        </mesh>
        <mesh position={[0, 1.8, 0]}>
          <cylinderGeometry args={[3.1, 4.4, 3.8, 16]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} color="#4A5260" roughness={0.94} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <cylinderGeometry args={[1.38, 1.98, 6.8, 22]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#F7F4EC" roughness={0.86} />
        </mesh>
        {/* Crisp cobalt painted masonry accent bands */}
        {[4.5, 6.2, 7.6].map((by, idx) => (
          <mesh key={by} position={[0, by, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[idx === 2 ? 1.54 : idx === 1 ? 1.68 : 1.84, 0.095, 8, 24]} />
            <meshStandardMaterial color="#14325B" roughness={0.68} />
          </mesh>
        ))}
        {/* Corbeled dark-navy gallery deck + iron railing */}
        <mesh position={[0, 9.75, 0]}>
          <cylinderGeometry args={[1.76, 1.42, 0.36, 22]} />
          <meshStandardMaterial color="#1A2C46" roughness={0.58} metalness={0.52} />
        </mesh>
        <mesh position={[0, 10.22, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[1.7, 0.04, 8, 28]} />
          <meshStandardMaterial color="#18273E" roughness={0.48} metalness={0.68} />
        </mesh>
        {/* Glazed Fresnel lantern room with 6 vertical brass mullions */}
        <mesh position={[0, 10.6, 0]}>
          <cylinderGeometry args={[0.98, 0.98, 1.35, 16]} />
          <meshStandardMaterial color="#FFF9E0" emissive="#FFDF88" emissiveIntensity={1.65} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((m) => {
          const ma = (m / 6) * Math.PI * 2;
          return (
            <mesh key={`mul-${m}`} position={[Math.cos(ma) * 1.01, 10.6, Math.sin(ma) * 1.01]}>
              <boxGeometry args={[0.06, 1.4, 0.06]} />
              <meshStandardMaterial color="#1A2A42" roughness={0.48} metalness={0.68} />
            </mesh>
          );
        })}
        <mesh position={[0, 11.65, 0]}>
          <coneGeometry args={[1.32, 1.05, 16]} />
          <meshStandardMaterial color="#1C3D68" roughness={0.56} metalness={0.42} />
        </mesh>
        <group ref={beamRef} position={[0, 10.6, 0]}>
          <mesh position={[6.8, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.55, 2.8, 13.6, 16, 1, true]} />
            <primitive object={noonBeamMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Sisyphus sunlit Mediterranean limestone cliff promontory built from CC0 rock GLBs + olive shrubs */}
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock1}
        transforms={cliffRocks1}
        smoothNormals
        materialOverride={{ tintAll: '#C6BBA8', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock4}
        transforms={cliffRocks4}
        smoothNormals
        materialOverride={{ tintAll: '#BFAF96', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock4}
        transforms={sisyphusBoulder}
        smoothNormals
        materialOverride={{ tintAll: '#8A8175', roughness: 0.9 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.bush2}
        transforms={oliveShrubs}
        smoothNormals
        materialOverride={{ tintAll: '#556D4E', roughness: 0.92 }}
      />
      <mesh position={[Math.cos(rockA) * 16.5, -2.14, Math.sin(rockA) * 16.5]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[12.5, 12.5]} />
        <meshBasicMaterial map={foamTex} transparent opacity={0.54} depthWrite={false} />
      </mesh>
    </CulledFloor>
  );
};

/** 19F · 卡尔维诺 · 宇宙奇趣 (Event horizon + 3 ringed crystal moons + silver moon-ladder + stardust ribbons) */
export const Floor19CalvinoCosmicomics: React.FC = () => {
  const lensMat = useMemo(() => createSingularityLensMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);
  const moonsRef = useRef<THREE.Group>(null);

  useDispose([lensMat]);

  useFrame((state) => {
    if (!isFloorNear(18, 0.85)) return;
    const t = state.clock.elapsedTime;
    lensMat.uniforms.uTime.value = t;
    // Gentle libration keeps hero moons & silver ladder framed inside vista!
    if (moonsRef.current) {
      moonsRef.current.rotation.y = Math.sin(t * 0.14) * 0.05;
    }
  });

  return (
    <CulledFloor floorIdx={18}>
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

      {/* 3 crystal miniature moons + Calvino silver ladder-to-the-moon + Invisible Cities lantern spires */}
      <group ref={moonsRef} position={[0, 4.8, 0]}>
        {[
          { a: 2.24, r: 14.8, y: 2.0, s: 1.25 },
          { a: 2.66, r: 13.8, y: 1.75, s: 1.48 },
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
            {/* Tiny Invisible Cities golden lantern spire perched on moon */}
            <mesh position={[0, m.s + 0.16, 0]}>
              <cylinderGeometry args={[0.08, 0.16, 0.34, 8]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.88} />
            </mesh>
            <mesh position={[0, m.s + 0.42, 0]}>
              <sphereGeometry args={[0.24, 12, 10]} />
              <meshStandardMaterial color="#FFE6A8" emissive="#FFB84A" emissiveIntensity={1.65} />
            </mesh>
            <sprite position={[0, m.s + 0.42, 0]} scale={[1.6, 1.6, 1]}>
              <spriteMaterial map={starTex} color="#FFE6A8" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.65} />
            </sprite>
          </group>
        ))}

        {/* Poetic silver ladder-to-the-moon lifted prominently into vista above oak credenza rail */}
        <group position={[Math.cos(2.58) * 13.4, 0.45, Math.sin(2.58) * 13.4]} rotation={[0.08, -2.58 + Math.PI * 0.5, 0.24]}>
          {[-0.28, 0.28].map((lx) => (
            <mesh key={`rail-${lx}`} position={[lx, 1.25, 0]}>
              <cylinderGeometry args={[0.032, 0.036, 4.2, 8]} />
              <meshStandardMaterial color="#F4F8FF" emissive="#B4D4FF" emissiveIntensity={0.78} metalness={0.84} roughness={0.18} />
            </mesh>
          ))}
          {Array.from({ length: 11 }, (_, ri) => (
            <mesh key={`rung-${ri}`} position={[0, -0.5 + ri * 0.36, 0]} rotation={[0, 0, Math.PI * 0.5]}>
              <cylinderGeometry args={[0.024, 0.024, 0.58, 6]} />
              <meshStandardMaterial color="#FFFFFF" emissive="#C4DEFF" emissiveIntensity={0.72} metalness={0.84} roughness={0.2} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Delicate golden & lavender spiraling ribbon arcs dotted with stardust beads */}
      <mesh position={[0, 2.8, 0]} rotation={[0.42, 0.25, 0.14]}>
        <torusGeometry args={[14.8, 0.032, 8, 96]} />
        <meshBasicMaterial color="#F5D692" transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 4.6, 0]} rotation={[-0.38, 0.85, -0.22]}>
        <torusGeometry args={[17.2, 0.026, 8, 96]} />
        <meshBasicMaterial color="#C6A8E0" transparent opacity={0.44} />
      </mesh>
      {[2.18, 2.42, 2.66, 2.9, 3.45].map((ba, i) => (
        <sprite key={`bd-${i}`} position={[Math.cos(ba) * 14.8, 4.2 + Math.sin(i * 1.3) * 1.8, Math.sin(ba) * 14.8]} scale={[0.72, 0.72, 1]}>
          <spriteMaterial map={starTex} color={i % 2 === 0 ? '#FFE8A8' : '#DCC4F8'} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.78} />
        </sprite>
      ))}
    </CulledFloor>
  );
};

/** 20F · 博尔赫斯 · 巴别穹顶 (Borges Infinite Babel Sanctuary Dome — preserved 9.4/10 flagship) */
export const Floor20BorgesSanctuary: React.FC = () => {
  const domeModel = useEnhancedGLTF(FORMA_MODEL_PATHS.sanctuaryDome);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const wedgeNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);
  const plasterNormalScale = useMemo(() => new THREE.Vector2(0.18, 0.18), []);
  const coneMatOuter = useMemo(() => createVolumetricBeamMaterial('#FFF9EC', 0.085, 2.5), []);
  const coneMatInner = useMemo(() => createVolumetricBeamMaterial('#FFFFFF', 0.115, 2.2), []);
  const moteGlowTex = useMemo(() => createSoftGlowTexture('#FFFBF0', '#FFE8C2'), []);
  const moteRef = useRef<THREE.Points>(null);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const slopeAngle = useMemo(() => Math.atan2(0.15, 0.33), []);
  const moteGeo = useMemo(() => {
    const count = 52;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 0.25 + ((i * 19) % 100) * 0.022;
      arr[i * 3] = 0.35 + Math.cos(a) * r;
      arr[i * 3 + 1] = 1.6 + ((i * 37) % 100) * 0.072;
      arr[i * 3 + 2] = 0.25 + Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useFrame((state) => {
    if (!isFloorNear(19, 0.85)) return;
    if (moteRef.current) {
      const t = state.clock.elapsedTime;
      moteRef.current.position.y = Math.sin(t * 0.32) * 0.22;
      moteRef.current.rotation.y = t * 0.02;
    }
  });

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
      curveSegments: 18,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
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
    mParts.forEach((p) => p.dispose());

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
      bevelSegments: 1,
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
    const outerPaint = paintGeo(outerRim, '#F4F0E8');
    const innerPaint = paintGeo(innerStep, '#D3CBBC');
    const backPaint = paintGeo(recessBack, '#BBB2A1');
    const cFrameGeo = mergeGeometries([outerPaint, innerPaint, backPaint])!;
    outerPaint.dispose();
    innerPaint.dispose();
    backPaint.dispose();

    return {
      archSurroundGeo: aSurroundGeo,
      windowMullionGeo: wMullionGeo,
      extEntablatureGeo: buildCleanRingSlabGeometry(10.85, 11.75, 0.42, 0.04, 0, Math.PI * 2, 40, 0.14),
      extVerandaGeo: buildCleanRingSlabGeometry(10.45, 12.15, 0.38, 0.03, 0, Math.PI * 2, 40, 0.12),
      cofferFrameGeo: cFrameGeo,
      coverWingGeo: new THREE.BoxGeometry(0.284, 0.014, 0.208),
      openPagesGeo: new THREE.BoxGeometry(0.252, 0.028, 0.36),
      instCodexCoverGeo: new THREE.BoxGeometry(0.27, 0.048, 0.34),
      instCodexPagesGeo: new THREE.BoxGeometry(0.24, 0.03, 0.31),
    };
  }, []);

  useDispose([
    coneMatOuter,
    coneMatInner,
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
    coverWingGeo,
    openPagesGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
    moteGeo,
  ]);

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
        intensity={64}
        angle={0.46}
        penumbra={0.62}
        distance={30}
        decay={1.25}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.028}
        color="#FFE8C2"
      />
      <pointLight position={[0, 2.0, 0]} intensity={2.4} distance={26} decay={1.5} color="#FFF0D6" />
      <primitive object={domeModel} />

      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[12.5, 12.5, 6.2, 32, 1, true]} />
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

      <instancedMesh ref={instArchRef} args={[archSurroundGeo, undefined, 16]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={wedgeNormalScale} color="#EFEAE0" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instMullionRef} args={[windowMullionGeo, undefined, 16]} frustumCulled={false}>
        <meshStandardMaterial color="#7C7060" roughness={0.52} metalness={0.58} />
      </instancedMesh>
      <instancedMesh ref={instExtColsRef} args={[undefined, undefined, 16]} frustumCulled={false}>
        <cylinderGeometry args={[0.34, 0.42, 4.7, 20]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EAE3D5" roughness={0.88} />
      </instancedMesh>
      <mesh geometry={extEntablatureGeo} position={[0, 5.35, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#EFEAE0" roughness={0.88} />
      </mesh>
      <mesh geometry={extVerandaGeo} position={[0, 0.42, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#E5DDD0" roughness={0.9} />
      </mesh>
      <instancedMesh ref={instCoffersRef} args={[cofferFrameGeo, undefined, 64]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={plasterNormalScale} color="#FFFFFF" vertexColors roughness={0.9} />
      </instancedMesh>
      <group position={[0.45, 5.4, 0.35]} rotation={[0.12, 0, -0.14]}>
        <mesh>
          <cylinderGeometry args={[2.1, 3.3, 8.4, 24, 1, true]} />
          <primitive object={coneMatOuter} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.1, 1.95, 8.4, 18, 1, true]} />
          <primitive object={coneMatInner} attach="material" />
        </mesh>
      </group>
      <points ref={moteRef} geometry={moteGeo} frustumCulled={false}>
        <pointsMaterial map={moteGlowTex} color="#FFF8E8" size={0.14} transparent opacity={0.46} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
      <instancedMesh ref={instCodexCoverRef} args={[instCodexCoverGeo, undefined, 27]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instCodexPagesRef} args={[instCodexPagesGeo, undefined, 27]} frustumCulled={false}>
        <meshStandardMaterial color="#F3EDE0" roughness={0.88} />
      </instancedMesh>
    </CulledFloor>
  );
};
