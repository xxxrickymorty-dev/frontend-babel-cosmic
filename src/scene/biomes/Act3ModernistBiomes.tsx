import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getProceduralPBRSuite } from '../pbrTextures';
import { InstancedNatureGLB, NATURE_MODEL_PATHS, type NatureInstanceTransform } from '../NatureAssets';
import { ParallaxHorizonBand } from '../ParallaxBackdrop';
import {
  createCumulusCloudMaterial,
  createPaperButterflyMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  buildFeatheredMistBandMaterial,
  createClockFaceTexture,
  createMistBandTexture,
  createSoftGlowTexture,
  createWaterRippleNormalTexture,
  isFloorNear,
  useDispose,
} from './shared';

let cachedVicBrick: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null = null;
/** Procedural soot-aged Victorian London brick facade with arched sash windows & gaslight */
function getVictorianBrickTextures() {
  if (cachedVicBrick) return cachedVicBrick;
  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  const eCanvas = document.createElement('canvas');
  cCanvas.width = eCanvas.width = w;
  cCanvas.height = eCanvas.height = h;
  const c = cCanvas.getContext('2d')!;
  const e = eCanvas.getContext('2d')!;

  // Soot-aged warm brown/charcoal brick base
  c.fillStyle = '#4B3E36';
  c.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);

  for (let by = 0; by < h; by += 12) {
    const off = (by / 12) % 2 === 0 ? 0 : 12;
    for (let bx = -12; bx < w; bx += 24) {
      const n = Math.sin(bx * 0.37 + by * 0.91) * 43758.5453;
      const f = n - Math.floor(n);
      c.fillStyle = f > 0.65 ? '#5E4638' : f > 0.3 ? '#463830' : '#3A312D';
      c.fillRect(bx + off + 1, by + 1, 22, 10);
    }
  }

  // Limestone stringcourses & arched sash windows
  const cols = 4;
  const rows = 8;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    c.fillStyle = '#6A6258';
    c.fillRect(0, r * ch, w, 5);
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 14;
      const wy = r * ch + 14;
      const ww = cw - 28;
      const wh = ch - 22;
      const seed = Math.sin(r * 21.7 + col * 57.3) * 43758.5453;
      const lit = seed - Math.floor(seed);

      // Stone sill & arch lintel
      c.fillStyle = '#756C60';
      c.fillRect(wx - 3, wy + wh - 2, ww + 6, 5);
      c.fillRect(wx - 2, wy - 4, ww + 4, 4);

      // Dark glass pane
      c.fillStyle = '#1E2228';
      c.beginPath();
      c.moveTo(wx, wy + wh);
      c.lineTo(wx, wy + 8);
      c.quadraticCurveTo(wx + ww * 0.5, wy - 2, wx + ww, wy + 8);
      c.lineTo(wx + ww, wy + wh);
      c.closePath();
      c.fill();

      // Warm gas-lit interior
      if (lit > 0.58) {
        const g = c.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, '#FFD488');
        g.addColorStop(1, '#CC7A32');
        c.fillStyle = g;
        c.fill();
        e.fillStyle = lit > 0.78 ? 'rgba(255, 206, 128, 0.92)' : 'rgba(240, 174, 92, 0.58)';
        e.fillRect(wx + 2, wy + 4, ww - 4, wh - 6);
      }

      // Sash mullions
      c.fillStyle = '#26211E';
      c.fillRect(wx + ww * 0.5 - 1, wy + 2, 2, wh - 2);
      c.fillRect(wx, wy + wh * 0.48, ww, 2);
    }
  }

  const mk = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  cachedVicBrick = { map: mk(cCanvas), emissiveMap: mk(eCanvas) };
  return cachedVicBrick;
}

let cachedArtDeco: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null = null;
/** High-detail 512x512 1920s Art Deco limestone & bronze vertical setback skyscraper facade */
function getArtDecoFacadeTextures() {
  if (cachedArtDeco) return cachedArtDeco;
  const w = 512;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  const eCanvas = document.createElement('canvas');
  cCanvas.width = eCanvas.width = w;
  cCanvas.height = eCanvas.height = h;
  const c = cCanvas.getContext('2d')!;
  const e = eCanvas.getContext('2d')!;

  // Rich twilight slate-limestone wall wash
  const wallGrad = c.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0, '#2E3848');
  wallGrad.addColorStop(0.5, '#202735');
  wallGrad.addColorStop(1, '#141923');
  c.fillStyle = wallGrad;
  c.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);

  const bays = 8;
  const bw = w / bays;

  // Vertical fluted limestone & antique-bronze pilasters separating tall window shafts
  for (let b = 0; b <= bays; b++) {
    const x = b * bw;
    c.fillStyle = '#475061';
    c.fillRect(x - 7, 0, 14, h);
    c.fillStyle = '#2A313E';
    c.fillRect(x - 4, 0, 2, h);
    c.fillRect(x + 2, 0, 2, h);
    c.fillStyle = '#A88C54';
    c.fillRect(x - 1, 0, 2, h);
  }

  // Ornate Art Deco horizontal chevron spandrel friezes
  for (const fy of [0, 140, 280, 420]) {
    c.fillStyle = '#3B4250';
    c.fillRect(0, fy, w, 16);
    c.fillStyle = '#B89858';
    c.fillRect(0, fy, w, 3);
    c.fillRect(0, fy + 13, w, 3);
    c.strokeStyle = 'rgba(210, 178, 108, 0.55)';
    c.lineWidth = 2;
    for (let x = 0; x < w; x += 16) {
      c.beginPath();
      c.moveTo(x, fy + 12);
      c.lineTo(x + 8, fy + 4);
      c.lineTo(x + 16, fy + 12);
      c.stroke();
    }
  }

  // Tall recessed arched / multi-pane Art Deco skyscraper windows with varied warm interior pools
  const rows = 16;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let b = 0; b < bays; b++) {
      const wx = b * bw + 11;
      const wy = r * rh + 4;
      const ww = bw - 22;
      const wh = rh - 8;
      const seed = Math.sin(r * 37.3 + b * 23.7) * 43758.5453;
      const f = seed - Math.floor(seed);

      // Recessed dark window shaft
      c.fillStyle = '#0D131F';
      c.beginPath();
      if (r % 4 === 0) {
        c.moveTo(wx, wy + wh);
        c.lineTo(wx, wy + ww * 0.42);
        c.quadraticCurveTo(wx + ww * 0.5, wy - 3, wx + ww, wy + ww * 0.42);
        c.lineTo(wx + ww, wy + wh);
      } else {
        c.rect(wx, wy, ww, wh);
      }
      c.closePath();
      c.fill();

      if (f > 0.56) {
        const g = c.createLinearGradient(wx, wy, wx, wy + wh);
        if (f > 0.84) {
          g.addColorStop(0, '#FFF1C8');
          g.addColorStop(1, '#E6A84C');
          e.fillStyle = 'rgba(255, 224, 152, 0.90)';
        } else if (f > 0.7) {
          g.addColorStop(0, '#E8C074');
          g.addColorStop(1, '#A66C2B');
          e.fillStyle = 'rgba(220, 166, 82, 0.55)';
        } else {
          g.addColorStop(0, '#96A9C4');
          g.addColorStop(1, '#4C5E78');
          e.fillStyle = 'rgba(130, 156, 198, 0.28)';
        }
        c.fillStyle = g;
        c.fill();
        e.fillRect(wx + 2, wy + 3, ww - 4, wh - 5);
      }

      // Slender bronze vertical & horizontal window mullions
      c.fillStyle = '#252B36';
      c.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      c.fillRect(wx, wy + wh * 0.52, ww, 1.5);
    }
  }

  const mk = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };
  cachedArtDeco = { map: mk(cCanvas), emissiveMap: mk(eCanvas) };
  return cachedArtDeco;
}

/** 9F · 狄更斯 · 雾都钟楼 (Victorian brick gabled skyline + Gothic Big Ben + grounded cast-iron Thames bridge & fog wisps) */
export const Floor09DickensLondon: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const brick = useMemo(() => getVictorianBrickTextures(), []);
  const clockTex = useMemo(() => createClockFaceTexture(), []);
  const lampGlowTex = useMemo(() => createSoftGlowTexture('#FFF4CC', '#FFA43C'), []);
  const mistBandMat = useMemo(() => buildFeatheredMistBandMaterial('#B8C2CC', 0.34), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);

  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const chimneyRef = useRef<THREE.InstancedMesh>(null);
  const pierRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampGlobeRef = useRef<THREE.InstancedMesh>(null);
  const mistGroupRef = useRef<THREE.Group>(null);

  const count = 28;
  const bridgeCount = 12;

  const { pitchedRoofGeo } = useMemo(() => {
    const g = new THREE.ConeGeometry(0.76, 1, 4);
    g.rotateY(Math.PI * 0.25);
    return { pitchedRoofGeo: g };
  }, []);

  useDispose([pitchedRoofGeo, mistBandMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    // Victorian gabled London brick buildings (avoid blocking benA = 2.62)
    if (bodyRef.current && roofRef.current && chimneyRef.current) {
      let bIdx = 0;
      for (let i = 0; i < count; i++) {
        let a = (i / count) * Math.PI * 2 + (i % 2) * 0.04;
        if (Math.abs(a - 2.62) < 0.14) a += a > 2.62 ? 0.14 : -0.14;
        const r = 21.5 + (i % 3) * 5.2;
        const w = 3.2 + (i % 3) * 0.9;
        const d = 3.0 + ((i + 1) % 3) * 0.85;
        const h = 19 + (i % 5) * 3.6;
        const baseY = -16;

        dummy.position.set(Math.cos(a) * r, baseY + h * 0.5, Math.sin(a) * r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        bodyRef.current.setMatrixAt(bIdx, dummy.matrix);

        dummy.position.set(Math.cos(a) * r, baseY + h + 1.85, Math.sin(a) * r);
        dummy.scale.set(w * 1.04, 3.8, d * 1.04);
        dummy.updateMatrix();
        roofRef.current.setMatrixAt(bIdx, dummy.matrix);

        dummy.position.set(
          Math.cos(a) * r + Math.sin(a) * (w * 0.2),
          baseY + h + 1.55,
          Math.sin(a) * r - Math.cos(a) * (w * 0.2)
        );
        dummy.scale.set(0.55, 3.6, 0.55);
        dummy.updateMatrix();
        chimneyRef.current.setMatrixAt(bIdx, dummy.matrix);
        bIdx++;
      }
      bodyRef.current.instanceMatrix.needsUpdate = true;
      roofRef.current.instanceMatrix.needsUpdate = true;
      chimneyRef.current.instanceMatrix.needsUpdate = true;
    }

    // Grounded Victorian cast-iron Thames bridge (piers plunge down to y = -7.5 beneath river!)
    if (pierRef.current && deckRef.current && archRef.current && lampPostRef.current && lampGlobeRef.current) {
      for (let i = 0; i < bridgeCount; i++) {
        const a = (i / bridgeCount) * Math.PI * 2;
        const nextA = ((i + 0.5) / bridgeCount) * Math.PI * 2;
        const r = 15.2;

        // Masonry stone piers firmly embedded into dark Thames river
        dummy.position.set(Math.cos(a) * r, -3.9, Math.sin(a) * r);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.set(1.25, 7.6, 1.9);
        dummy.updateMatrix();
        pierRef.current.setMatrixAt(i, dummy.matrix);

        // Continuous riveted deck beam connecting piers
        dummy.position.set(Math.cos(nextA) * r, -0.15, Math.sin(nextA) * r);
        dummy.rotation.set(0, -nextA + Math.PI * 0.5, 0);
        dummy.scale.set(8.2, 0.55, 1.7);
        dummy.updateMatrix();
        deckRef.current.setMatrixAt(i, dummy.matrix);

        // Arched cast-iron rib seated squarely between adjacent piers
        dummy.position.set(Math.cos(nextA) * r, -2.5, Math.sin(nextA) * r);
        dummy.rotation.set(0, -nextA + Math.PI * 0.5, 0);
        dummy.scale.set(1, 0.72, 1);
        dummy.updateMatrix();
        archRef.current.setMatrixAt(i, dummy.matrix);

        // Scrolled gas-lamp post mounted atop each pier
        dummy.position.set(Math.cos(a) * (r - 0.65), 1.95, Math.sin(a) * (r - 0.65));
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(a) * (r - 0.65), 3.92, Math.sin(a) * (r - 0.65));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampGlobeRef.current.setMatrixAt(i, dummy.matrix);
      }
      pierRef.current.instanceMatrix.needsUpdate = true;
      deckRef.current.instanceMatrix.needsUpdate = true;
      archRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampGlobeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    if (!isFloorNear(8, 0.85)) return;
    mistBandMat.uniforms.uTime.value = state.clock.elapsedTime;
    if (mistGroupRef.current) {
      mistGroupRef.current.rotation.y += Math.min(delta, 0.05) * 0.014;
    }
  });

  const benA = 2.62;
  return (
    <CulledFloor floorIdx={8}>
      {/* Dark reflective River Thames surface */}
      <mesh position={[0, -5.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 78, 64]} />
        <meshStandardMaterial color="#18222C" roughness={0.28} metalness={0.48} />
      </mesh>

      {/* Instanced Victorian brick skyline + pitched slate roofs + chimney pots */}
      <instancedMesh ref={bodyRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={brick.map}
          emissiveMap={brick.emissiveMap}
          emissive="#FFB85C"
          emissiveIntensity={0.68}
          color="#A69A90"
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={roofRef} args={[pitchedRoofGeo, undefined, count]} frustumCulled={false}>
        <meshStandardMaterial color="#252C34" roughness={0.82} metalness={0.22} />
      </instancedMesh>
      <instancedMesh ref={chimneyRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#4A3830" roughness={0.92} />
      </instancedMesh>

      {/* Hero Gothic Palace of Westminster / Big Ben Clock Tower dead-center */}
      <group position={[Math.cos(benA) * 20.5, -13.2, Math.sin(benA) * 20.5]} rotation={[0, -benA - Math.PI * 0.5, 0]}>
        {/* Lower flanking Westminster Gothic wing */}
        <mesh position={[-5.2, 8.2, -0.8]}>
          <boxGeometry args={[6.8, 16.4, 3.2]} />
          <meshStandardMaterial map={brick.map} emissiveMap={brick.emissiveMap} emissive="#FFBA62" emissiveIntensity={0.55} color="#A69882" roughness={0.9} />
        </mesh>
        <mesh position={[-5.2, 17.5, -0.8]}>
          <boxGeometry args={[7.0, 2.2, 3.0]} />
          <meshStandardMaterial color="#2A323A" roughness={0.8} />
        </mesh>

        {/* Main Gothic stone shaft + corner buttress pilasters */}
        <mesh position={[0, 10, 0]}>
          <boxGeometry args={[3.6, 20, 3.6]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#B8A990" roughness={0.9} />
        </mesh>
        {[-1.78, 1.78].map((px) =>
          [-1.78, 1.78].map((pz) => (
            <mesh key={`bt-${px}-${pz}`} position={[px, 10.6, pz]}>
              <boxGeometry args={[0.42, 21.4, 0.42]} />
              <meshStandardMaterial color="#9E8F76" roughness={0.88} />
            </mesh>
          ))
        )}

        {/* Clock belfry block + projecting cornice ledge */}
        <mesh position={[0, 19.65, 0]}>
          <boxGeometry args={[4.6, 0.55, 4.6]} />
          <meshStandardMaterial color="#8F8068" roughness={0.86} />
        </mesh>
        <mesh position={[0, 21.8, 0]}>
          <boxGeometry args={[4.25, 4.15, 4.25]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#C6B69C" roughness={0.88} />
        </mesh>
        {/* 4 iconic corner Gothic spire pinnacles */}
        {[-2.08, 2.08].map((px) =>
          [-2.08, 2.08].map((pz) => (
            <group key={`pin-${px}-${pz}`} position={[px, 24.0, pz]}>
              <mesh position={[0, 0.65, 0]}>
                <boxGeometry args={[0.48, 1.3, 0.48]} />
                <meshStandardMaterial color="#C8B89C" roughness={0.86} />
              </mesh>
              <mesh position={[0, 2.15, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                <coneGeometry args={[0.36, 1.85, 4]} />
                <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.38} metalness={0.82} />
              </mesh>
            </group>
          ))
        )}

        {/* 4 glowing opal clock dials with crisp amber belfry glow */}
        {[
          { pos: [0, 21.8, 2.16] as [number, number, number], rot: [0, 0, 0] as [number, number, number] },
          { pos: [0, 21.8, -2.16] as [number, number, number], rot: [0, Math.PI, 0] as [number, number, number] },
          { pos: [2.16, 21.8, 0] as [number, number, number], rot: [0, Math.PI * 0.5, 0] as [number, number, number] },
          { pos: [-2.16, 21.8, 0] as [number, number, number], rot: [0, -Math.PI * 0.5, 0] as [number, number, number] },
        ].map((f, idx) => (
          <mesh key={idx} position={f.pos} rotation={f.rot}>
            <circleGeometry args={[1.58, 28]} />
            <meshStandardMaterial map={clockTex} emissiveMap={clockTex} emissive="#FFE09C" emissiveIntensity={1.42} />
          </mesh>
        ))}
        <sprite position={[0, 21.8, 2.38]} scale={[5.2, 5.2, 1]}>
          <spriteMaterial map={lampGlowTex} color="#FFD280" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.28} />
        </sprite>

        {/* Steep dark-slate Gothic pyramid spire + brass louvre belt + weathervane */}
        <mesh position={[0, 24.3, 0]}>
          <boxGeometry args={[3.4, 0.9, 3.4]} />
          <meshStandardMaterial color="#2C333B" roughness={0.78} metalness={0.4} />
        </mesh>
        <mesh position={[0, 27.6, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[2.9, 6.4, 4]} />
          <meshStandardMaterial color="#303842" roughness={0.76} metalness={0.38} />
        </mesh>
        <mesh position={[0, 31.4, 0]}>
          <cylinderGeometry args={[0.04, 0.14, 2.4, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
        </mesh>
        <mesh position={[0, 30.8, 0]}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.26} metalness={0.92} />
        </mesh>
      </group>

      {/* Instanced grounded Thames river bridge (masonry piers + continuous deck + cast-iron arches + gas lamps) */}
      <instancedMesh ref={pierRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#4A4D52" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={deckRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2A2F35" roughness={0.62} metalness={0.65} />
      </instancedMesh>
      <instancedMesh ref={archRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <torusGeometry args={[3.5, 0.22, 8, 22, Math.PI]} />
        <meshStandardMaterial color="#242930" roughness={0.58} metalness={0.72} />
      </instancedMesh>
      <instancedMesh ref={lampPostRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.055, 0.11, 3.85, 8]} />
        <meshStandardMaterial color="#23272D" roughness={0.52} metalness={0.78} />
      </instancedMesh>
      <instancedMesh ref={lampGlobeRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <sphereGeometry args={[0.28, 12, 10]} />
        <meshStandardMaterial color="#FFE1A8" emissive="#FFA842" emissiveIntensity={1.45} />
      </instancedMesh>
      {/* Warm round gas-lamp glow halos at hero piers */}
      {[1.58, 2.09, 2.62, 3.14, 3.66].map((a, idx) => (
        <sprite key={`halo-${idx}`} position={[Math.cos(a) * 14.55, 3.92, Math.sin(a) * 14.55]} scale={[2.1, 2.1, 1]}>
          <spriteMaterial map={lampGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.55} />
        </sprite>
      ))}

      {/* Soft layered drifting Victorian Thames fog (no hard ring edges) */}
      <group ref={mistGroupRef}>
        <mesh position={[0, -1.2, 0]}>
          <cylinderGeometry args={[18.8, 20.4, 5.2, 48, 1, true]} />
          <primitive object={mistBandMat} attach="material" />
        </mesh>
        {[2.2, 2.7, 3.25, 3.8].map((a, i) => (
          <sprite key={`fog-${i}`} position={[Math.cos(a) * 17.5, -0.4 + (i % 2) * 0.9, Math.sin(a) * 17.5]} scale={[14, 5.2, 1]}>
            <spriteMaterial map={mistTex} color="#AAB4BE" transparent opacity={0.28} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </CulledFloor>
  );
};

/** 10F · 托尔斯泰 · 冬铁道 (Instanced stone viaduct + continuous-glide Imperial Russian steam train + billowing steam plume + snow-laden pines) */
export const Floor10TolstoyWinter: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);
  const snowDotTex = useMemo(() => createSoftGlowTexture('#FFFFFF', '#D8ECFF'), []);
  const headlampGlowTex = useMemo(() => createSoftGlowTexture('#FFF8DC', '#FFBF5E'), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#FFE8B0', 0.11, 2.2), []);

  const snowRef = useRef<THREE.Points>(null);
  const pierRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const parapetRef = useRef<THREE.InstancedMesh>(null);
  const lampRef = useRef<THREE.InstancedMesh>(null);
  const trainRef = useRef<THREE.Group>(null);
  const steamRefs = useRef<Array<THREE.Sprite | null>>([]);

  const snowCount = 180;
  const spanCount = 12;

  const { snowGeo, snowSpruceTransforms, birchTransforms, snowRockTransforms } = useMemo(() => {
    const pos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 4.2 + ((i * 31) % 100) * 0.2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = ((i * 0.43) % 12.5) - 0.5;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    // Strictly clear of r = 19.2 stone viaduct ring (inner r=12.2–14.2, outer r=23.6–31.0)
    const spruces: NatureInstanceTransform[] = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 + 0.08;
      const isInner = i < 7;
      const r = isInner ? 12.4 + (i % 3) * 0.85 : 23.8 + (i % 4) * 2.1;
      const h = isInner ? 4.4 + (i % 3) * 0.85 : 6.4 + (i % 4) * 1.1;
      return {
        position: [Math.cos(a) * r, -1.4, Math.sin(a) * r],
        height: h,
        scaleXZ: 0.96,
        rotationY: a * 1.7,
      };
    });
    const birches: NatureInstanceTransform[] = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + 0.22;
      const isInner = i < 5;
      const r = isInner ? 12.8 + (i % 2) * 1.1 : 24.4 + (i % 3) * 2.4;
      const h = isInner ? 4.8 + (i % 2) * 0.9 : 6.8 + (i % 3) * 0.95;
      return {
        position: [Math.cos(a) * r, -1.4, Math.sin(a) * r],
        height: h,
        scaleXZ: 0.92,
        rotationY: -a + i * 0.65,
      };
    });
    const rocks: NatureInstanceTransform[] = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const r = i % 2 === 0 ? 13.0 : 25.0;
      return {
        position: [Math.cos(a) * r, -1.48, Math.sin(a) * r],
        height: 1.2 + (i % 3) * 0.42,
        scaleXZ: 1.25,
        rotationY: i * 0.9,
      };
    });

    return { snowGeo: sGeo, snowSpruceTransforms: spruces, birchTransforms: birches, snowRockTransforms: rocks };
  }, []);

  useDispose([snowGeo, beamMat]);

  const snowSpeeds = useMemo(
    () => Array.from({ length: snowCount }, (_, i) => 0.45 + (i % 5) * 0.14),
    []
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();

    // Instanced arched stone railway viaduct (r = 19.2, rail deck top at y = 4.86)
    if (pierRef.current && deckRef.current && archRef.current && parapetRef.current && lampRef.current) {
      for (let i = 0; i < spanCount; i++) {
        const a = (i / spanCount) * Math.PI * 2;
        const midA = ((i + 0.5) / spanCount) * Math.PI * 2;
        const r = 19.2;

        dummy.position.set(Math.cos(a) * r, 1.5, Math.sin(a) * r);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.set(1.5, 6.2, 2.2);
        dummy.updateMatrix();
        pierRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(midA) * r, 4.46, Math.sin(midA) * r);
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(10.5, 0.78, 2.35);
        dummy.updateMatrix();
        deckRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(midA) * r, 1.4, Math.sin(midA) * r);
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(1.12, 0.85, 1);
        dummy.updateMatrix();
        archRef.current.setMatrixAt(i, dummy.matrix);

        // Snow-capped inner viaduct parapet ledge
        dummy.position.set(Math.cos(midA) * (r - 1.06), 4.94, Math.sin(midA) * (r - 1.06));
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(10.5, 0.24, 0.34);
        dummy.updateMatrix();
        parapetRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(a) * (r - 1.02), 5.38, Math.sin(a) * (r - 1.02));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampRef.current.setMatrixAt(i, dummy.matrix);
      }
      pierRef.current.instanceMatrix.needsUpdate = true;
      deckRef.current.instanceMatrix.needsUpdate = true;
      archRef.current.instanceMatrix.needsUpdate = true;
      parapetRef.current.instanceMatrix.needsUpdate = true;
      lampRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    if (!isFloorNear(9, 0.85)) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Continuous smooth forward glide crossing hero vista (locomotive & headlamp framed cleanly left-of-center!)
    if (trainRef.current) {
      trainRef.current.rotation.y = -2.42 + Math.sin(t * 0.08) * 0.015 - (t * 0.014);
    }

    // Billowing steam plume puffs rising & trailing smoothly behind locomotive stack
    for (let i = 0; i < 6; i++) {
      const sp = steamRefs.current[i];
      if (!sp) continue;
      const phase = ((t * 0.55 + i / 6) % 1);
      const lift = phase * 3.8;
      const trail = phase * 5.2;
      sp.position.set(0.0, 2.55 + lift, 1.42 - trail);
      const sc = 1.05 + phase * 3.4;
      sp.scale.set(sc, sc * 0.72, 1);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.opacity = Math.sin(phase * Math.PI) * 0.52;
    }

    // Gentle wind-curled snowfall
    if (snowRef.current) {
      const attr = snowRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        let y = arr[i * 3 + 1] - snowSpeeds[i] * dt;
        if (y < -1.0) y = 11.8;
        arr[i * 3 + 1] = y;
      }
      attr.needsUpdate = true;
      snowRef.current.rotation.y += dt * 0.018;
    }
  });

  // Train car angular offsets along circular viaduct (r = 19.2): 0=Loco, 1=Tender, 2..5=Pullman coaches
  const cars = useMemo(
    () => [
      { kind: 'loco' as const, ang: 0.0 },
      { kind: 'tender' as const, ang: -0.19 },
      { kind: 'coach' as const, ang: -0.39 },
      { kind: 'coach' as const, ang: -0.59 },
      { kind: 'coach' as const, ang: -0.79 },
      { kind: 'coach' as const, ang: -0.99 },
    ],
    []
  );

  return (
    <CulledFloor floorIdx={9}>
      {/* Textured undulating winter snowfield */}
      <mesh position={[0, -1.4, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.5, 72, 64]} />
        <meshStandardMaterial map={pbr.lunarAlbedo} color="#DCE7F3" roughness={0.94} />
      </mesh>

      {/* Instanced arched stone viaduct + snow-capped parapet + amber lanterns (lighter weathered stone reads clearly vs snow) */}
      <instancedMesh ref={pierRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#8D9BAE" emissive="#1E2632" emissiveIntensity={0.28} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={deckRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8A98AB" emissive="#1C2430" emissiveIntensity={0.22} roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={archRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <torusGeometry args={[3.9, 0.44, 6, 14, Math.PI]} />
        <meshStandardMaterial color="#7B899C" emissive="#1A222E" emissiveIntensity={0.22} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={parapetRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#EBF2FA" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={lampRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color="#FFE6B8" emissive="#FFAE42" emissiveIntensity={1.55} />
      </instancedMesh>
      {/* Subtle golden viaduct lantern bounce halos along hero stone arches */}
      {[2.09, 2.62, 3.14, 3.66].map((a, idx) => (
        <sprite key={`vl-${idx}`} position={[Math.cos(a) * 18.18, 5.38, Math.sin(a) * 18.18]} scale={[2.4, 2.4, 1]}>
          <spriteMaterial map={headlampGlowTex} color="#FFB852" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.38} />
        </sprite>
      ))}

      {/* Continuous steel rails ring resting flush on viaduct */}
      {[18.72, 19.68].map((rr) => (
        <mesh key={rr} position={[0, 4.86, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[rr, 0.045, 5, 64]} />
          <meshStandardMaterial color="#3A4048" metalness={0.85} roughness={0.36} />
        </mesh>
      ))}

      {/* Sculpted Imperial Russian Steam Locomotive + Coal Tender + Warm Pullman Coaches */}
      <group ref={trainRef} position={[0, 4.88, 0]}>
        {cars.map((car, idx) => {
          const r = 19.2;
          return (
            <group key={idx} position={[Math.cos(car.ang) * r, 0, Math.sin(car.ang) * r]} rotation={[0, -car.ang, 0]}>
              {car.kind === 'loco' && (
                <>
                  {/* Chassis frame + wheel bogies */}
                  <mesh position={[0, 0.42, 0]}>
                    <boxGeometry args={[1.42, 0.34, 4.4]} />
                    <meshStandardMaterial color="#181D24" roughness={0.62} metalness={0.65} />
                  </mesh>
                  {[-1.4, -0.55, 0.45, 1.35].map((wz) => (
                    <mesh key={wz} position={[0, 0.24, wz]} rotation={[0, 0, Math.PI * 0.5]}>
                      <cylinderGeometry args={[0.32, 0.32, 1.56, 14]} />
                      <meshStandardMaterial color="#252A32" metalness={0.78} roughness={0.42} />
                    </mesh>
                  ))}
                  {/* Brass coupling rods & piston cylinders flanking wheel bogies */}
                  {[-0.81, 0.81].map((rx) => (
                    <group key={`rod-${rx}`}>
                      <mesh position={[rx, 0.26, -0.05]}>
                        <boxGeometry args={[0.05, 0.08, 2.85]} />
                        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
                      </mesh>
                      <mesh position={[rx, 0.34, 1.52]} rotation={[Math.PI * 0.5, 0, 0]}>
                        <cylinderGeometry args={[0.16, 0.16, 0.55, 10]} />
                        <meshStandardMaterial color="#28303A" roughness={0.48} metalness={0.74} />
                      </mesh>
                    </group>
                  ))}
                  {/* Warm firebox ember glow beneath engineer cab */}
                  <mesh position={[-0.45, 0.46, -1.32]}>
                    <boxGeometry args={[0.62, 0.22, 0.82]} />
                    <meshBasicMaterial color="#FF6E24" transparent opacity={0.85} />
                  </mesh>
                  <sprite position={[-0.82, 0.52, -1.32]} scale={[1.9, 1.15, 1]}>
                    <spriteMaterial map={headlampGlowTex} color="#FF7A28" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.58} />
                  </sprite>
                  {/* Cylindrical riveted steam boiler + brass bands */}
                  <mesh position={[0, 1.12, 0.52]} rotation={[Math.PI * 0.5, 0, 0]}>
                    <cylinderGeometry args={[0.66, 0.66, 2.85, 22]} />
                    <meshStandardMaterial color="#1E252E" roughness={0.48} metalness={0.72} />
                  </mesh>
                  {[-0.2, 0.65, 1.45].map((bz) => (
                    <mesh key={bz} position={[0, 1.12, bz]}>
                      <torusGeometry args={[0.675, 0.032, 8, 24]} />
                      <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.9} />
                    </mesh>
                  ))}
                  {/* Steam dome & tall flanged smokestack */}
                  <mesh position={[0, 1.88, 0.25]}>
                    <sphereGeometry args={[0.32, 14, 12]} />
                    <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
                  </mesh>
                  <mesh position={[0, 2.02, 1.42]}>
                    <cylinderGeometry args={[0.26, 0.19, 0.92, 12]} />
                    <meshStandardMaterial color="#161A20" roughness={0.46} metalness={0.72} />
                  </mesh>
                  <mesh position={[0, 2.48, 1.42]} rotation={[Math.PI * 0.5, 0, 0]}>
                    <torusGeometry args={[0.25, 0.045, 8, 16]} />
                    <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.9} />
                  </mesh>
                  {/* Crimson cowcatcher */}
                  <mesh position={[0, 0.34, 2.38]} rotation={[0.45, 0, 0]}>
                    <coneGeometry args={[0.76, 0.68, 4]} />
                    <meshStandardMaterial color="#8A2828" roughness={0.62} metalness={0.35} />
                  </mesh>
                  {/* Warm engineer cab + firebox windows */}
                  <mesh position={[0, 1.24, -1.35]}>
                    <boxGeometry args={[1.56, 1.5, 1.48]} />
                    <meshStandardMaterial color="#23303E" roughness={0.66} metalness={0.38} />
                  </mesh>
                  <mesh position={[0, 2.04, -1.35]}>
                    <boxGeometry args={[1.72, 0.14, 1.66]} />
                    <meshStandardMaterial color="#DCE6F0" roughness={0.9} />
                  </mesh>
                  <mesh position={[-0.79, 1.38, -1.32]}>
                    <boxGeometry args={[0.04, 0.44, 0.58]} />
                    <meshStandardMaterial color="#FFE2A0" emissive="#FF9E38" emissiveIntensity={1.65} />
                  </mesh>
                  {/* Blazing headlamp + warm volumetric cone */}
                  <mesh position={[0, 1.18, 2.02]}>
                    <sphereGeometry args={[0.22, 12, 10]} />
                    <meshStandardMaterial color="#FFF6D8" emissive="#FFD070" emissiveIntensity={2.0} />
                  </mesh>
                  <sprite position={[0, 1.18, 2.18]} scale={[2.4, 2.4, 1]}>
                    <spriteMaterial map={headlampGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.78} />
                  </sprite>
                  <mesh position={[0, 1.12, 5.2]} rotation={[-Math.PI * 0.5, 0, 0]}>
                    <cylinderGeometry args={[0.18, 1.65, 6.2, 16, 1, true]} />
                    <primitive object={beamMat} attach="material" />
                  </mesh>
                  {/* Animated billowing steam plume sprites */}
                  {[0, 1, 2, 3, 4, 5].map((si) => (
                    <sprite
                      key={`st-${si}`}
                      ref={(el) => {
                        steamRefs.current[si] = el;
                      }}
                      position={[0, 2.6 + si * 0.5, 1.2 - si * 0.7]}
                    >
                      <spriteMaterial map={mistTex} color="#EBF2FA" transparent opacity={0.4} depthWrite={false} />
                    </sprite>
                  ))}
                </>
              )}

              {car.kind === 'tender' && (
                <>
                  <mesh position={[0, 0.72, 0]}>
                    <boxGeometry args={[1.42, 0.92, 2.65]} />
                    <meshStandardMaterial color="#1F2832" roughness={0.62} metalness={0.48} />
                  </mesh>
                  <mesh position={[0, 1.28, 0]} scale={[1.15, 0.42, 1.8]}>
                    <dodecahedronGeometry args={[0.55, 0]} />
                    <meshStandardMaterial color="#1A1B1E" roughness={0.95} />
                  </mesh>
                </>
              )}

              {car.kind === 'coach' && (
                <>
                  {/* Mahogany Pullman carriage body + snow-dusted clerestory roof */}
                  <mesh position={[0, 0.88, 0]}>
                    <boxGeometry args={[1.44, 1.28, 3.35]} />
                    <meshStandardMaterial color="#4A2B26" roughness={0.68} metalness={0.22} />
                  </mesh>
                  <mesh position={[0, 1.56, 0]}>
                    <boxGeometry args={[1.56, 0.16, 3.48]} />
                    <meshStandardMaterial color="#242C36" roughness={0.72} />
                  </mesh>
                  <mesh position={[0, 1.7, 0]}>
                    <boxGeometry args={[1.05, 0.18, 3.15]} />
                    <meshStandardMaterial color="#E6EEF6" roughness={0.92} />
                  </mesh>
                  {/* Warm glowing brass-framed windows on both sides */}
                  {[-1.08, -0.36, 0.36, 1.08].map((wz) => (
                    <React.Fragment key={wz}>
                      <mesh position={[-0.73, 0.98, wz]}>
                        <boxGeometry args={[0.04, 0.42, 0.46]} />
                        <meshStandardMaterial color="#FFE6A8" emissive="#FFA63E" emissiveIntensity={1.45} />
                      </mesh>
                      <mesh position={[0.73, 0.98, wz]}>
                        <boxGeometry args={[0.04, 0.42, 0.46]} />
                        <meshStandardMaterial color="#FFE6A8" emissive="#FFA63E" emissiveIntensity={1.45} />
                      </mesh>
                    </React.Fragment>
                  ))}
                  {[-1.1, 1.1].map((wz) => (
                    <mesh key={`w-${wz}`} position={[0, 0.24, wz]} rotation={[0, 0, Math.PI * 0.5]}>
                      <cylinderGeometry args={[0.24, 0.24, 1.52, 10]} />
                      <meshStandardMaterial color="#22262C" metalness={0.75} roughness={0.42} />
                    </mesh>
                  ))}
                </>
              )}
            </group>
          );
        })}
      </group>

      {/* Multi-tiered snow-laden boreal spruce forest clear of viaduct */}
      {/* 2.5D twilight winter forest horizon (Rockwell Kent Maine Coast, CMA 1922.1132 CC0) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_10f_winter.webp"
        floorIdx={9}
        radius={44}
        height={22}
        yOffset={8.4}
        opacity={0.82}
        tintHex="#8AA7CC"
        repeatX={2}
        parallaxY={0.75}
        parallaxRot={0.03}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.pineTreeSnow1}
        transforms={snowSpruceTransforms}
        materialOverride={{ foliageColor: '#213B3D', snowColor: '#DCE8F5', trunkColor: '#4A392E', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.birchTreeSnow1}
        transforms={birchTransforms}
        materialOverride={{ foliageColor: '#3A534E', snowColor: '#E2ECF6', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rockSnow1}
        transforms={snowRockTransforms}
        materialOverride={{ snowColor: '#DCE8F5', roughness: 0.94 }}
      />

      {/* Soft round falling snowflakes (zero polka dots!) */}
      <points ref={snowRef} geometry={snowGeo} frustumCulled={false}>
        <pointsMaterial map={snowDotTex} color="#FFFFFF" size={0.21} transparent opacity={0.85} depthWrite={false} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 11F · 马尔克斯 · 马孔多 (Macondo soft sunset clouds, elevated terracotta village & belfry, Zeppelin airship, faceted ice prism & golden butterfly ribbon) */
export const Floor11MarquezMacondo: React.FC = () => {
  const cloudMat = useMemo(() => createCumulusCloudMaterial('#FCE2BE', '#C9A8BC'), []);
  const butterflyMat = useMemo(() => createPaperButterflyMaterial(), []);
  const iceGlowTex = useMemo(() => createSoftGlowTexture('#F2FDFF', '#62C8FF'), []);
  const lanternGlowTex = useMemo(() => createSoftGlowTexture('#FFF2C8', '#FFA83E'), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const butterfliesRef = useRef<THREE.InstancedMesh>(null);
  const airshipRef = useRef<THREE.Group>(null);
  const propRef = useRef<THREE.Group>(null);
  const iceRef = useRef<THREE.Group>(null);
  const pollenRef = useRef<THREE.Points>(null);

  const cloudCount = 120;
  const butterflyCount = 180;

  const { envelopeGeo, pitchedRoofGeo, riggingGeo, pollenGeo } = useMemo(() => {
    // Classic rounded Zeppelin dirigible profile (never rocket-sharp!)
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const x = (t - 0.5) * 5.2;
      const r = Math.pow(Math.sin(t * Math.PI), 0.68) * 1.18 * (1 - 0.06 * (1 - t));
      pts.push(new THREE.Vector2(Math.max(0.01, r), x));
    }
    const env = new THREE.LatheGeometry(pts, 32);
    env.rotateZ(-Math.PI * 0.5);

    const roof = new THREE.ConeGeometry(1, 1, 4);
    roof.rotateY(Math.PI * 0.25);

    const linesPos = new Float32Array([
      -1.15, -0.96, 0.44, -0.58, -1.65, 0.22,
      -1.15, -0.96, -0.44, -0.58, -1.65, -0.22,
      0.0, -1.14, 0.5, 0.0, -1.65, 0.22,
      0.0, -1.14, -0.5, 0.0, -1.65, -0.22,
      1.05, -0.96, 0.44, 0.58, -1.65, 0.22,
      1.05, -0.96, -0.44, 0.58, -1.65, -0.22,
    ]);
    const rig = new THREE.BufferGeometry();
    rig.setAttribute('position', new THREE.BufferAttribute(linesPos, 3));

    const pCount = 60;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = 2.0 + ((i * 37) % 100) * 0.013;
      const r = 10.5 + ((i * 19) % 100) * 0.095;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = 3.2 + ((i * 23) % 100) * 0.068;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));

    return { envelopeGeo: env, pitchedRoofGeo: roof, riggingGeo: rig, pollenGeo: pGeo };
  }, []);

  useDispose([cloudMat, butterflyMat, envelopeGeo, pitchedRoofGeo, riggingGeo, pollenGeo]);

  // Keep clouds gently soft & submerged beneath the elevated village mesa
  const cloudSeeds = useMemo(
    () =>
      Array.from({ length: cloudCount }, (_, i) => {
        const a = (i / cloudCount) * Math.PI * 2 * 3 + (i % 5) * 0.11;
        const r = 16.5 + (i % 4) * 6.0;
        const y = -1.6 + (i % 3) * 1.1;
        return {
          a,
          r,
          y,
          sx: 4.8 + (i % 4) * 1.4,
          sy: 0.72 + (i % 3) * 0.22,
          sz: 4.2 + ((i + 1) % 3) * 1.2,
        };
      }),
    []
  );

  const bSeeds = useMemo(
    () =>
      Array.from({ length: butterflyCount }, (_, i) => {
        const isRibbon = i < 120;
        if (isRibbon) {
          const u = i / 120;
          return {
            isRibbon: true,
            u,
            rOff: Math.sin(u * Math.PI * 3.0) * 1.4 + ((i * 17) % 11 - 5) * 0.22,
            yOff: Math.sin(u * Math.PI * 2.0 - 0.3) * 1.0 + ((i * 23) % 9 - 4) * 0.18,
            speed: 0.032 + (i % 5) * 0.006,
            phase: i * 0.65,
            s: 0.42 + (i % 4) * 0.08,
          };
        }
        return {
          isRibbon: false,
          u: (i - 120) / 60,
          rOff: 9.8 + (i % 6) * 1.85,
          yOff: 2.2 + (i % 6) * 1.05,
          speed: 0.14 + (i % 4) * 0.05,
          phase: i * 0.73,
          s: 0.38 + (i % 3) * 0.09,
        };
      }),
    []
  );

  // Elevated Macondo colonial terracotta village cleanly visible above oak credenza!
  const villageHouses = useMemo(
    () => [
      { a: 2.54, r: 19.2, y: 4.95, w: 1.9, h: 1.45, d: 1.7, wall: '#E8D2B2', roof: '#B84B32', rot: 0.16 },
      { a: 2.62, r: 18.4, y: 5.25, w: 1.85, h: 1.65, d: 1.65, wall: '#ECBE88', roof: '#C45938', rot: -0.2 },
      { a: 2.71, r: 19.6, y: 5.15, w: 2.15, h: 1.8, d: 1.85, wall: '#DFB699', roof: '#A6422C', rot: 0.1 },
      { a: 2.80, r: 18.8, y: 4.85, w: 1.75, h: 1.4, d: 1.6, wall: '#F0DFC2', roof: '#C25E3A', rot: -0.14 },
    ],
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!isFloorNear(10, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    butterflyMat.uniforms.uTime.value = t;
    if (cloudsRef.current) {
      for (let i = 0; i < cloudCount; i++) {
        const c = cloudSeeds[i];
        const a = c.a + t * 0.006;
        dummy.position.set(Math.cos(a) * c.r, c.y + Math.sin(t * 0.28 + i) * 0.09, Math.sin(a) * c.r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        cloudsRef.current.setMatrixAt(i, dummy.matrix);
      }
      cloudsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (butterfliesRef.current) {
      for (let i = 0; i < butterflyCount; i++) {
        const b = bSeeds[i];
        if (b.isRibbon) {
          const u = (b.u + t * b.speed) % 1;
          const a = 2.02 + u * 1.24;
          const r = 12.2 + b.rOff;
          const y = 5.65 + b.yOff + Math.sin(t * 1.85 + b.phase) * 0.34;
          dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          dummy.rotation.set(Math.sin(t * 1.4 + b.phase) * 0.18, -a + Math.PI * 0.5, Math.cos(t * 1.1 + b.phase) * 0.2);
          dummy.scale.set(b.s * 1.08, b.s * 0.82, b.s * 1.08);
        } else {
          const a = b.u * Math.PI * 2 + t * b.speed * 0.32;
          dummy.position.set(Math.cos(a) * b.rOff, b.yOff + Math.sin(t * 1.6 + b.phase) * 0.42, Math.sin(a) * b.rOff);
          dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
          dummy.scale.set(b.s, b.s * 0.72, b.s);
        }
        dummy.updateMatrix();
        butterfliesRef.current.setMatrixAt(i, dummy.matrix);
      }
      butterfliesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (airshipRef.current) {
      airshipRef.current.position.y = 8.45 + Math.sin(t * 0.52) * 0.18;
      airshipRef.current.rotation.z = 0.05 + Math.sin(t * 0.34) * 0.025;
    }
    if (propRef.current) {
      propRef.current.rotation.x += dt * 7.5;
    }
    if (iceRef.current) {
      iceRef.current.position.y = 6.05 + Math.sin(t * 0.72) * 0.18;
      iceRef.current.rotation.y += dt * 0.24;
    }
    if (pollenRef.current) {
      pollenRef.current.position.y = Math.sin(t * 0.38) * 0.28;
      pollenRef.current.rotation.y = Math.sin(t * 0.12) * 0.02;
    }
  });

  const airA = 2.40;
  const iceA = 2.20;
  const belfryA = 2.66;

  const { palmTransforms, macondoBushTransforms } = useMemo(() => {
    const palms: NatureInstanceTransform[] = [1.82, 2.08, 2.98, 3.26, 4.45, 5.18, 5.75].map((a, i) => ({
      position: [Math.cos(a) * (17.2 + (i % 3) * 1.4), 0.2, Math.sin(a) * (17.2 + (i % 3) * 1.4)],
      height: 5.7 + (i % 3) * 0.72,
      scaleXZ: 0.96,
      rotationY: a + i * 0.85,
    }));
    const bushes: NatureInstanceTransform[] = [2.46, 2.58, 2.74, 2.86, 2.92, 4.2, 5.0, 5.6].map((a, i) => ({
      position: [Math.cos(a) * (17.8 + (i % 2) * 0.8), i < 5 ? 4.3 : 1.0, Math.sin(a) * (17.8 + (i % 2) * 0.8)],
      height: 1.05 + (i % 3) * 0.22,
      scaleXZ: 1.15,
      rotationY: i * 1.2,
    }));
    return { palmTransforms: palms, macondoBushTransforms: bushes };
  }, []);

  return (
    <CulledFloor floorIdx={10}>
      {/* Soft low-contrast cloud floor + feathered sunset mist sprites (zero hard oval outlines!) */}
      <instancedMesh ref={cloudsRef} args={[undefined, undefined, cloudCount]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <primitive object={cloudMat} attach="material" />
      </instancedMesh>
      {[2.05, 2.35, 2.65, 2.95, 3.35, 3.68].map((a, idx) => (
        <sprite
          key={`cl-${idx}`}
          position={[Math.cos(a) * 18.8, idx < 4 ? 3.8 + (idx % 2) * 0.65 : 0.4, Math.sin(a) * 18.8]}
          scale={[13.5, 5.2, 1]}
        >
          <spriteMaterial map={mistTex} color={idx % 2 === 0 ? '#FCE3BE' : '#E7C8D2'} transparent opacity={0.62} depthWrite={false} />
        </sprite>
      ))}

      {/* Elevated Macondo hillside cloud-island & charming terracotta colonial village */}
      <group position={[Math.cos(2.67) * 19.0, 4.35, Math.sin(2.67) * 19.0]} rotation={[0, -2.67 + Math.PI * 0.5, 0]}>
        <mesh scale={[7.8, 0.92, 3.0]}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color="#E6C59E" roughness={0.95} />
        </mesh>
      </group>
      {villageHouses.map((h, idx) => (
        <group
          key={`house-${idx}`}
          position={[Math.cos(h.a) * h.r, h.y, Math.sin(h.a) * h.r]}
          rotation={[0, -h.a + Math.PI * 0.5 + h.rot, 0]}
        >
          <mesh position={[0, h.h * 0.5, 0]}>
            <boxGeometry args={[h.w, h.h, h.d]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} color={h.wall} roughness={0.9} />
          </mesh>
          <mesh geometry={pitchedRoofGeo} position={[0, h.h + 0.48, 0]} scale={[h.w * 0.86, 1.05, h.d * 0.86]}>
            <meshStandardMaterial color={h.roof} roughness={0.86} />
          </mesh>
          {[-0.4, 0.4].map((wx) => (
            <mesh key={wx} position={[wx, h.h * 0.54, h.d * 0.51]}>
              <boxGeometry args={[0.28, 0.48, 0.06]} />
              <meshStandardMaterial color="#FFE3A8" emissive="#FFA63E" emissiveIntensity={1.2} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Colonial church belfry cleanly separated right of dirigible with warm terracotta sunset rim */}
      <group position={[Math.cos(belfryA) * 19.2, 5.15, Math.sin(belfryA) * 19.2]} rotation={[0, -belfryA + Math.PI * 0.5, 0]}>
        <mesh position={[0, 1.5, 0]}>
          <boxGeometry args={[1.38, 3.0, 1.38]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#F2E3CA" emissive="#B8824A" emissiveIntensity={0.18} roughness={0.86} />
        </mesh>
        <mesh position={[0, 3.35, 0]}>
          <boxGeometry args={[1.18, 0.78, 1.18]} />
          <meshStandardMaterial color="#E6D2B2" roughness={0.88} />
        </mesh>
        <mesh position={[0, 3.35, 0.6]}>
          <boxGeometry args={[0.42, 0.52, 0.08]} />
          <meshStandardMaterial color="#FFDFA0" emissive="#FF9E38" emissiveIntensity={1.35} />
        </mesh>
        <mesh geometry={pitchedRoofGeo} position={[0, 4.3, 0]} scale={[0.98, 1.28, 0.98]}>
          <meshStandardMaterial color="#A83E28" roughness={0.84} />
        </mesh>
        <mesh position={[0, 5.2, 0]}>
          <cylinderGeometry args={[0.026, 0.036, 0.68, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.25} metalness={0.92} />
        </mesh>
        <mesh position={[0, 5.32, 0]} rotation={[0, 0, Math.PI * 0.5]}>
          <cylinderGeometry args={[0.022, 0.022, 0.38, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.25} metalness={0.92} />
        </mesh>
        <sprite position={[0, 3.35, 0.75]} scale={[2.1, 2.1, 1]}>
          <spriteMaterial map={lanternGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.44} />
        </sprite>
      </group>

      {/* Hero Classic Brass-Banded Zeppelin Airship framed cleanly above-left of village */}
      <group
        ref={airshipRef}
        position={[Math.cos(airA) * 14.6, 8.45, Math.sin(airA) * 14.6]}
        rotation={[0, -airA + Math.PI * 0.36, 0.05]}
        scale={0.92}
      >
        <mesh geometry={envelopeGeo}>
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#F7EFE0" roughness={0.78} />
        </mesh>
        <mesh rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[1.18, 0.05, 10, 40]} />
          <meshStandardMaterial color="#9E4232" roughness={0.68} />
        </mesh>
        {[-1.52, -0.78, 0.78, 1.52].map((rx, idx) => {
          const rad = idx === 1 || idx === 2 ? 1.12 : 0.9;
          return (
            <mesh key={idx} position={[rx, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[rad, 0.026, 8, 36]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.9} />
            </mesh>
          );
        })}
        <mesh position={[2.68, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
          <coneGeometry args={[0.16, 0.42, 14]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
        </mesh>
        {/* Refined muted oxblood & ochre brass-trimmed rudder fins */}
        <mesh position={[-1.96, 0.74, 0]} rotation={[0, 0, 0.2]}>
          <boxGeometry args={[1.05, 0.62, 0.055]} />
          <meshStandardMaterial color="#A24234" roughness={0.8} />
        </mesh>
        <mesh position={[-2.48, 0.78, 0]} rotation={[0, 0, 0.2]}>
          <boxGeometry args={[0.08, 0.66, 0.085]} />
          <meshStandardMaterial color="#E6C67A" emissive="#B88C38" emissiveIntensity={0.32} roughness={0.28} metalness={0.92} />
        </mesh>
        <mesh position={[-1.96, -0.68, 0]} rotation={[0, 0, -0.2]}>
          <boxGeometry args={[0.96, 0.56, 0.055]} />
          <meshStandardMaterial color="#A24234" roughness={0.8} />
        </mesh>
        <mesh position={[-1.96, 0, 0.68]} rotation={[0, 0.16, 0]}>
          <boxGeometry args={[0.98, 0.055, 0.64]} />
          <meshStandardMaterial color="#C8935B" roughness={0.78} />
        </mesh>
        <mesh position={[-1.96, 0, -0.68]} rotation={[0, -0.16, 0]}>
          <boxGeometry args={[0.98, 0.055, 0.64]} />
          <meshStandardMaterial color="#C8935B" roughness={0.78} />
        </mesh>
        <lineSegments geometry={riggingGeo}>
          <lineBasicMaterial color="#4A3A28" transparent opacity={0.68} />
        </lineSegments>
        <mesh position={[0, -1.84, 0]}>
          <boxGeometry args={[1.82, 0.48, 0.62]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#7A4C2C" roughness={0.74} />
        </mesh>
        <mesh position={[0, -1.56, 0]}>
          <boxGeometry args={[1.92, 0.08, 0.7]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
        </mesh>
        {[-0.56, -0.19, 0.19, 0.56].map((wx) => (
          <React.Fragment key={wx}>
            <mesh position={[wx, -1.82, 0.32]}>
              <boxGeometry args={[0.21, 0.19, 0.04]} />
              <meshStandardMaterial color="#FFF0C4" emissive="#FFA83E" emissiveIntensity={1.55} />
            </mesh>
            <mesh position={[wx, -1.82, -0.32]}>
              <boxGeometry args={[0.21, 0.19, 0.04]} />
              <meshStandardMaterial color="#FFF0C4" emissive="#FFA83E" emissiveIntensity={1.55} />
            </mesh>
          </React.Fragment>
        ))}
        <group ref={propRef} position={[-1.06, -1.84, 0]}>
          <mesh rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.07, 0.07, 0.22, 10]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.04, 0.88, 0.13]} />
            <meshStandardMaterial color="#E0BE74" roughness={0.3} metalness={0.9} />
          </mesh>
          <mesh rotation={[Math.PI * 0.5, 0, 0]}>
            <boxGeometry args={[0.04, 0.88, 0.13]} />
            <meshStandardMaterial color="#E0BE74" roughness={0.3} metalness={0.9} />
          </mesh>
        </group>
      </group>

      {/* Faceted Glowing Macondo Ice-Crystal Cluster on left-center vista */}
      <group ref={iceRef} position={[Math.cos(iceA) * 13.4, 6.05, Math.sin(iceA) * 13.4]}>
        <sprite scale={[4.2, 4.2, 1]}>
          <spriteMaterial map={iceGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.5} />
        </sprite>
        <mesh rotation={[0.18, 0.35, -0.14]}>
          <octahedronGeometry args={[0.88, 0]} />
          <meshStandardMaterial color="#C8F0FF" emissive="#42B2F5" emissiveIntensity={0.62} transparent opacity={0.78} roughness={0.08} metalness={0.28} />
        </mesh>
        <mesh position={[0.48, -0.22, 0.2]} rotation={[-0.3, 0.9, 0.42]} scale={[0.46, 0.88, 0.46]}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial color="#E2F8FF" emissive="#6AC8FF" emissiveIntensity={0.55} transparent opacity={0.76} roughness={0.08} metalness={0.26} />
        </mesh>
        <mesh position={[-0.44, -0.16, -0.18]} rotation={[0.42, -0.6, -0.35]} scale={[0.42, 0.82, 0.42]}>
          <octahedronGeometry args={[0.74, 0]} />
          <meshStandardMaterial color="#D6F4FF" emissive="#58BFFF" emissiveIntensity={0.52} transparent opacity={0.74} roughness={0.08} metalness={0.24} />
        </mesh>
      </group>

      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.palmTree1}
        transforms={palmTransforms}
        materialOverride={{ foliageColor: '#4E7A48', trunkColor: '#6C4F38', roughness: 0.9 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.bush1}
        transforms={macondoBushTransforms}
        materialOverride={{ foliageColor: '#567B42', roughness: 0.92 }}
      />
      <instancedMesh ref={butterfliesRef} args={[undefined, undefined, butterflyCount]} frustumCulled={false}>
        <planeGeometry args={[1, 0.65, 2, 1]} />
        <primitive object={butterflyMat} attach="material" />
      </instancedMesh>
      <points ref={pollenRef} geometry={pollenGeo} frustumCulled={false}>
        <pointsMaterial map={lanternGlowTex} color="#FFE4A4" size={0.24} transparent opacity={0.58} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 12F · 菲茨杰拉德 · 绿光 (Instanced stepped Art Deco Manhattan skyline + rippled Long Island Sound + shimmering Emerald Green Light beacon) */
export const Floor12FitzgeraldDeco: React.FC = () => {
  const deco = useMemo(() => getArtDecoFacadeTextures(), []);
  const rippleNormal = useMemo(() => createWaterRippleNormalTexture(), []);
  const waterNormalScale = useMemo(() => new THREE.Vector2(0.48, 0.48), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#F7D894', 0.055, 2.5), []);
  const emeraldGlowTex = useMemo(() => createSoftGlowTexture('#D4FFE8', '#14E080'), []);
  const emeraldTrailMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color('#1CE88A') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float wave = sin(vUv.y * 42.0 - uTime * 2.6) * 0.5 + 0.5;
            float fine = sin(vUv.y * 88.0 + uTime * 3.8 + vUv.x * 16.0) * 0.5 + 0.5;
            float xMask = exp(-pow((vUv.x - 0.5) / mix(0.14, 0.34, vUv.y), 2.0));
            float yMask = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
            float shimmer = mix(0.32, 1.0, wave * 0.65 + fine * 0.35);
            vec3 col = mix(uColor, vec3(0.84, 1.0, 0.92), shimmer * 0.42);
            gl_FragColor = vec4(col, xMask * yMask * shimmer * 0.52);
          }
        `,
      }),
    []
  );

  const searchRef = useRef<THREE.Group>(null);
  const greenOrbRef = useRef<THREE.Mesh>(null);
  const greenGlowRef = useRef<THREE.Sprite>(null);
  const reflectRef = useRef<THREE.Mesh>(null);

  const tier1Ref = useRef<THREE.InstancedMesh>(null);
  const tier2Ref = useRef<THREE.InstancedMesh>(null);
  const tier3Ref = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const spireRef = useRef<THREE.InstancedMesh>(null);

  const towerCount = 20;

  useDispose([beamMat, emeraldTrailMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (!tier1Ref.current || !tier2Ref.current || !tier3Ref.current || !crownRef.current || !spireRef.current) return;
    let idx = 0;
    for (let i = 0; i < towerCount; i++) {
      let a = (i / towerCount) * Math.PI * 2;
      // Leave clean open bay channel around Gatsby's Green Light dock (dockA = 2.48 rad)!
      if (Math.abs(a - 2.48) < 0.24) a += a >= 2.48 ? 0.26 : -0.26;
      const r = 24.5 + (i % 3) * 4.4;
      const h = 15.2 + (i % 4) * 2.8;
      const w = 3.4 + (i % 3) * 0.72;
      const baseY = -12.8;

      dummy.position.set(Math.cos(a) * r, baseY + h * 0.5, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      tier1Ref.current.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, baseY + h + 1.35, Math.sin(a) * r);
      dummy.scale.set(w * 0.72, 2.7, w * 0.72);
      dummy.updateMatrix();
      tier2Ref.current.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, baseY + h + 3.4, Math.sin(a) * r);
      dummy.scale.set(w * 0.46, 1.85, w * 0.46);
      dummy.updateMatrix();
      tier3Ref.current.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, baseY + h + 5.0, Math.sin(a) * r);
      dummy.scale.set(w * 0.3, 1.85, w * 0.3);
      dummy.updateMatrix();
      crownRef.current.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, baseY + h + 6.9, Math.sin(a) * r);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spireRef.current.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
    tier1Ref.current.instanceMatrix.needsUpdate = true;
    tier2Ref.current.instanceMatrix.needsUpdate = true;
    tier3Ref.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
    spireRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    if (!isFloorNear(11, 0.85)) return;
    const t = state.clock.elapsedTime;
    rippleNormal.offset.x = (t * 0.018) % 1;
    rippleNormal.offset.y = (t * 0.012) % 1;
    emeraldTrailMat.uniforms.uTime.value = t;
    if (searchRef.current) {
      searchRef.current.rotation.y = Math.sin(t * 0.32) * 0.22;
    }
    if (greenOrbRef.current) {
      greenOrbRef.current.scale.setScalar(1.0 + Math.sin(t * 2.1) * 0.09);
    }
    if (greenGlowRef.current) {
      const s = 1.75 + Math.sin(t * 2.1) * 0.24;
      greenGlowRef.current.scale.set(s, s, 1);
    }
  });

  const dockA = 2.48;
  return (
    <CulledFloor floorIdx={11}>
      {/* Rippled midnight Long Island Sound water plane */}
      <mesh position={[0, -5.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 78, 64]} />
        <meshStandardMaterial
          color="#091528"
          normalMap={rippleNormal}
          normalScale={waterNormalScale}
          roughness={0.16}
          metalness={0.55}
        />
      </mesh>

      {/* Instanced 5-tier Art Deco skyline (90+ draw calls collapsed -> 5!) */}
      <instancedMesh ref={tier1Ref} args={[undefined, undefined, towerCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={deco.map}
          emissiveMap={deco.emissiveMap}
          emissive="#FFCF7C"
          emissiveIntensity={0.96}
          color="#46566E"
          roughness={0.54}
          metalness={0.42}
        />
      </instancedMesh>
      <instancedMesh ref={tier2Ref} args={[undefined, undefined, towerCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#58677E" emissive="#182234" emissiveIntensity={0.3} roughness={0.5} metalness={0.56} />
      </instancedMesh>
      <instancedMesh ref={tier3Ref} args={[undefined, undefined, towerCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} emissive="#7A5A22" emissiveIntensity={0.32} roughness={0.32} metalness={0.86} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[undefined, undefined, towerCount]} frustumCulled={false}>
        <coneGeometry args={[0.92, 1, 4]} />
        <meshStandardMaterial color="#FFE294" emissive="#D8A842" emissiveIntensity={0.62} roughness={0.22} metalness={0.94} />
      </instancedMesh>
      <instancedMesh ref={spireRef} args={[undefined, undefined, towerCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.04, 0.14, 2.4, 8]} />
        <meshStandardMaterial color="#F2D27C" emissive="#B88B30" emissiveIntensity={0.36} roughness={0.2} metalness={0.96} />
      </instancedMesh>

      {/* Iconic Gatsby Pier & Crisp Emerald Green Beacon clearly visible above credenza rail */}
      <group position={[Math.cos(dockA) * 16.0, 5.45, Math.sin(dockA) * 16.0]} rotation={[0, -dockA + Math.PI * 0.5, 0]}>
        {/* Elevated timber pier deck, railings & mooring pilings */}
        <mesh position={[0, -0.14, 0.8]}>
          <boxGeometry args={[2.1, 0.28, 5.6]} />
          <meshStandardMaterial color="#664A32" emissive="#1C140C" emissiveIntensity={0.22} roughness={0.86} />
        </mesh>
        {[-0.96, 0.96].map((rx) => (
          <mesh key={`rail-${rx}`} position={[rx, 0.52, 0.8]}>
            <boxGeometry args={[0.08, 0.08, 5.2]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.36} metalness={0.82} />
          </mesh>
        ))}
        {[-0.86, 0.86].map((px) =>
          [-1.4, 0.6, 2.6].map((pz) => (
            <group key={`pile-${px}-${pz}`}>
              <mesh position={[px, -5.2, pz]}>
                <cylinderGeometry args={[0.12, 0.14, 10.6, 8]} />
                <meshStandardMaterial color="#3B2B1E" roughness={0.92} />
              </mesh>
              <mesh position={[px, 0.34, pz]}>
                <cylinderGeometry args={[0.14, 0.12, 0.72, 8]} />
                <meshStandardMaterial color="#5A402A" roughness={0.88} />
              </mesh>
            </group>
          ))
        )}
        {/* Ornate brass Art Deco nautical beacon with glass dome mullions */}
        <mesh position={[0, 0.92, -1.55]}>
          <cylinderGeometry args={[0.11, 0.22, 1.88, 12]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
        </mesh>
        <mesh position={[0, 1.78, -1.55]}>
          <cylinderGeometry args={[0.32, 0.24, 0.12, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((m) => {
          const ma = (m / 6) * Math.PI * 2;
          return (
            <mesh key={`mul-${m}`} position={[Math.cos(ma) * 0.3, 2.02, -1.55 + Math.sin(ma) * 0.3]}>
              <cylinderGeometry args={[0.016, 0.016, 0.48, 6]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.9} />
            </mesh>
          );
        })}
        <mesh position={[0, 2.38, -1.55]}>
          <coneGeometry args={[0.38, 0.28, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
        </mesh>
        <mesh ref={greenOrbRef} position={[0, 2.02, -1.55]}>
          <sphereGeometry args={[0.24, 20, 20]} />
          <meshStandardMaterial color="#C8FFE0" emissive="#18E082" emissiveIntensity={1.85} roughness={0.12} />
        </mesh>
        <sprite ref={greenGlowRef} position={[0, 2.02, -1.55]} scale={[1.55, 1.55, 1]}>
          <spriteMaterial map={emeraldGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.48} />
        </sprite>
        <pointLight position={[0, 2.02, -1.2]} intensity={0.85} distance={8} color="#4AE89F" />
        {/* Animated rippling emerald beacon reflection trail across Long Island Sound */}
        <mesh ref={reflectRef} position={[0, -10.34, 4.9]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <planeGeometry args={[2.8, 15.0]} />
          <primitive object={emeraldTrailMat} attach="material" />
        </mesh>
      </group>

      <group ref={searchRef}>
        {[0.8, 2.38, 4.4].map((a, idx) => (
          <mesh key={idx} position={[Math.cos(a) * 19, 6.5, Math.sin(a) * 19]} rotation={[0.4, -a, -0.28]}>
            <cylinderGeometry args={[0.42, 2.5, 28, 20, 1, true]} />
            <primitive object={beamMat} attach="material" />
          </mesh>
        ))}
      </group>
    </CulledFloor>
  );
};
