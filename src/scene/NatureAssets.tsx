import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGLTF } from '@react-three/drei';
import { useDispose } from './biomes/shared';

export const NATURE_MODEL_PATHS = {
  willow1: '/models/nature/Willow_1.glb',
  willow2: '/models/nature/Willow_2.glb',
  commonTree1: '/models/nature/CommonTree_1.glb',
  pineTree1: '/models/nature/PineTree_1.glb',
  pineTree2: '/models/nature/PineTree_2.glb',
  pineTreeSnow1: '/models/nature/PineTree_Snow_1.glb',
  birchTreeSnow1: '/models/nature/BirchTree_Snow_1.glb',
  palmTree1: '/models/nature/PalmTree_1.glb',
  bush1: '/models/nature/Bush_1.glb',
  bush2: '/models/nature/Bush_2.glb',
  flowers: '/models/nature/Flowers.glb',
  rock1: '/models/nature/Rock_1.glb',
  rock4: '/models/nature/Rock_4.glb',
  rockSnow1: '/models/nature/Rock_Snow_1.glb',
} as const;

export interface NatureInstanceTransform {
  position: [number, number, number];
  /** Target world-space height in meters (all models normalized to height = 1.0, min.y = 0). */
  height: number;
  rotationY?: number;
  /** Optional relative XZ width multiplier compared to height (default 1.0). */
  scaleXZ?: number;
  tiltX?: number;
  tiltZ?: number;
}

export interface NatureMaterialOverride {
  foliageColor?: string;
  trunkColor?: string;
  snowColor?: string;
  tintAll?: string;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

type MaterialKind = 'trunk' | 'foliage' | 'snow' | 'rock' | 'flower' | 'other';

function classifyNatureMaterial(mat: THREE.Material): MaterialKind {
  const name = (mat.name || '').toLowerCase();
  if (name.includes('snow')) return 'snow';
  if (name.includes('wood') || name.includes('white') || name.includes('black') || name.includes('bark') || name.includes('trunk')) {
    return 'trunk';
  }
  if (name.includes('darkgreen') || name.includes('green') || name.includes('leaf') || name.includes('leaves') || name.includes('foliage')) {
    return 'foliage';
  }
  if (name.includes('rock') || name.includes('stone')) return 'rock';
  if (name.includes('cyan') || name.includes('yellow') || name.includes('pink') || name.includes('flower') || name.includes('petal')) {
    return 'flower';
  }
  return 'other';
}

interface NormalizedSubmesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

interface InstancedNatureGLBProps {
  url: string;
  transforms: NatureInstanceTransform[];
  materialOverride?: NatureMaterialOverride;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Weld coincident vertices before computing vertex normals to soften faceted low-poly canopies. */
  smoothNormals?: boolean;
}

const InstancedNatureGLBInner: React.FC<InstancedNatureGLBProps> = ({
  url,
  transforms,
  materialOverride,
  castShadow = false,
  receiveShadow = true,
  smoothNormals = false,
}) => {
  const gltf = useGLTF(url);
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);

  const { submeshes, disposables } = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const rootInv = gltf.scene.matrixWorld.clone().invert();
    const collected: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    const combinedBox = new THREE.Box3();

    gltf.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
      const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
      const baseMat = matList[0];
      if (!baseMat) return;
      const geo = obj.geometry.clone();
      const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
      geo.applyMatrix4(relMat);
      geo.computeBoundingBox();
      if (geo.boundingBox) combinedBox.union(geo.boundingBox);
      collected.push({ geo, mat: baseMat });
    });

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    combinedBox.getSize(size);
    combinedBox.getCenter(center);
    const safeH = size.y > 1e-4 ? size.y : 1;
    const invH = 1 / safeH;

    const builtSubmeshes: NormalizedSubmesh[] = [];
    const toDispose: Array<{ dispose: () => void }> = [];

    for (const item of collected) {
      let finalGeo = item.geo;
      finalGeo.translate(-center.x, -combinedBox.min.y, -center.z);
      finalGeo.scale(invH, invH, invH);
      if (smoothNormals) {
        try {
          // Strip existing split normals so mergeVertices welds across hard facet boundaries
          finalGeo.deleteAttribute('normal');
          const welded = mergeVertices(finalGeo, 1e-3);
          if (welded && welded.attributes.position.count > 0) {
            finalGeo.dispose();
            finalGeo = welded;
          }
        } catch {
          // Keep original geometry safely if attribute mismatch occurs
        }
      }
      finalGeo.computeVertexNormals();
      finalGeo.computeBoundingSphere();
      toDispose.push(finalGeo);

      const src = item.mat;
      const kind = classifyNatureMaterial(src);
      const baseCol =
        src instanceof THREE.MeshStandardMaterial ? src.color.clone() : new THREE.Color('#889988');

      // Apply subtle, harmonious museum-palette material overrides per semantic slot
      if (materialOverride?.tintAll) {
        baseCol.set(materialOverride.tintAll);
      } else if (kind === 'foliage' && materialOverride?.foliageColor) {
        baseCol.set(materialOverride.foliageColor);
      } else if (kind === 'trunk' && materialOverride?.trunkColor) {
        // Preserve birch dark bark flecks when overriding trunk color
        if (!src.name.toLowerCase().includes('black')) {
          baseCol.set(materialOverride.trunkColor);
        }
      } else if (kind === 'snow' && materialOverride?.snowColor) {
        baseCol.set(materialOverride.snowColor);
      } else if (kind === 'flower') {
        // Soften Quaternius neon cyan into delicate Monet lavender-blue
        if (src.name.toLowerCase().includes('cyan')) baseCol.set('#A5B5E2');
        if (src.name.toLowerCase().includes('yellow')) baseCol.set('#F2C8D8');
      } else if (kind === 'trunk') {
        // Warm natural bark luminance slightly for R3F linear ACES workflow
        if (src.name.toLowerCase().includes('white')) baseCol.set('#DDD8CF');
        else if (src.name.toLowerCase().includes('black')) baseCol.set('#2B2624');
        else baseCol.set('#5C4636');
      } else if (kind === 'snow') {
        baseCol.set('#E6EEF6');
      } else if (kind === 'rock') {
        baseCol.set('#5A626D');
      } else if (kind === 'foliage') {
        baseCol.multiplyScalar(1.35);
      }

      const mat = new THREE.MeshStandardMaterial({
        color: baseCol,
        roughness: materialOverride?.roughness ?? (kind === 'snow' ? 0.94 : 0.89),
        metalness: 0.0,
        flatShading: false,
      });
      if (materialOverride?.emissive) {
        mat.emissive.set(materialOverride.emissive);
        mat.emissiveIntensity = materialOverride.emissiveIntensity ?? 0.15;
      }
      toDispose.push(mat);

      builtSubmeshes.push({ geometry: finalGeo, material: mat });
    }

    return { submeshes: builtSubmeshes, disposables: toDispose };
  }, [
    gltf.scene,
    smoothNormals,
    materialOverride?.foliageColor,
    materialOverride?.trunkColor,
    materialOverride?.snowColor,
    materialOverride?.tintAll,
    materialOverride?.roughness,
    materialOverride?.emissive,
    materialOverride?.emissiveIntensity,
  ]);

  useDispose(disposables);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    for (let s = 0; s < submeshes.length; s++) {
      const im = meshRefs.current[s];
      if (!im) continue;
      for (let i = 0; i < transforms.length; i++) {
        const tf = transforms[i];
        const xz = tf.scaleXZ ?? 1;
        dummy.position.set(tf.position[0], tf.position[1], tf.position[2]);
        dummy.rotation.set(tf.tiltX ?? 0, tf.rotationY ?? 0, tf.tiltZ ?? 0);
        dummy.scale.set(tf.height * xz, tf.height, tf.height * xz);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.count = transforms.length;
      im.instanceMatrix.needsUpdate = true;
    }
  }, [submeshes, transforms]);

  if (transforms.length === 0) return null;

  return (
    <group>
      {submeshes.map((sm, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[sm.geometry, sm.material, transforms.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

/**
 * GPU-instanced CC0 Quaternius stylized nature GLB renderer.
 * Normalized to height = 1.0 & min.y = 0, wrapped in local Suspense so lazy asset loads never blank the canvas.
 */
export const InstancedNatureGLB: React.FC<InstancedNatureGLBProps> = (props) => {
  return (
    <React.Suspense fallback={null}>
      <InstancedNatureGLBInner {...props} />
    </React.Suspense>
  );
};

// ===========================================================================
// Real CC0 PBR Assets (3DAssets.dev + Poly Haven Photogrammetry)
// Preserves authored PBR textures, normals, roughness, AO, alpha cutouts & vertex colors.
// ===========================================================================

export const CC0_MODEL_PATHS = {
  // Trees & botanicals (3DAssets.dev CC0 1.0)
  willow_mature: '/models/cc0/willow_mature.glb',
  willow_dense: '/models/cc0/willow_dense.glb',
  cherry_blossom: '/models/cc0/cherry_blossom.glb',
  scots_pine: '/models/cc0/scots_pine.glb',
  alpine_spruce: '/models/cc0/alpine_spruce.glb',
  snow_spruce: '/models/cc0/snow_spruce.glb',
  snow_boulder: '/models/cc0/snow_boulder.glb',
  dwarf_pine: '/models/cc0/dwarf_pine.glb',
  palm_tall: '/models/cc0/palm_tall.glb',
  palm_young: '/models/cc0/palm_young.glb',
  lily_pads_3d: '/models/cc0/lily_pads_3d.glb',

  // Cliffs, rocks & terrain modules (3DAssets.dev CC0 1.0)
  cliff_face: '/models/cc0/cliff_face.glb',
  cliff_top_grass: '/models/cc0/cliff_top_grass.glb',
  cliff_eroded: '/models/cc0/cliff_eroded.glb',
  coast_boulder: '/models/cc0/coast_boulder.glb',

  // Architecture & landmarks (3DAssets.dev CC0 1.0)
  keepers_cottage: '/models/cc0/keepers_cottage.glb',
  keepers_outbuilding: '/models/cc0/keepers_outbuilding.glb',
  coast_garden_wall: '/models/cc0/coast_garden_wall.glb',
  japan_arched_bridge: '/models/cc0/japan_arched_bridge.glb',
  china_pavilion: '/models/cc0/china_pavilion.glb',
  china_stone_bridge: '/models/cc0/china_stone_bridge.glb',
  colonial_building: '/models/cc0/colonial_building.glb',
  stone_quay: '/models/cc0/stone_quay.glb',
  greek_ruin_brazier: '/models/cc0/greek_ruin_brazier.glb',
  greek_well: '/models/cc0/greek_well.glb',
  gothic_parapet: '/models/cc0/gothic_parapet.glb',

  // Poly Haven photogrammetry (CC0 1.0, packed self-contained GLBs)
  moon_rock_01: '/models/cc0/moon_rock_01.glb',
  moon_rock_03: '/models/cc0/moon_rock_03.glb',
  ph_fern_02: '/models/cc0/ph_fern_02.glb',
  ph_street_lamp_01: '/models/cc0/ph_street_lamp_01.glb',
  ph_rock_moss_01: '/models/cc0/ph_rock_moss_01.glb',
  ph_boulder_01: '/models/cc0/ph_boulder_01.glb',
  ph_tree_stump_01: '/models/cc0/ph_tree_stump_01.glb',
  ph_coastal_rock_01: '/models/cc0/ph_coastal_rock_01.glb',
  ph_shrub_03: '/models/cc0/ph_shrub_03.glb',
  ph_shrub_04: '/models/cc0/ph_shrub_04.glb',

  // Sketchfab CC-BY 4.0 weeping willows (evolveduk, vervoortward — web-optimized GLBs)
  sf_willow_evolveduk: '/models/cc0/sf_willow_evolveduk.glb',
  sf_willow_leaning: '/models/cc0/sf_willow_leaning.glb',
} as const;

export type CC0ModelKey = keyof typeof CC0_MODEL_PATHS;

const ACT_CC0_PRELOAD: Record<1 | 2 | 3 | 4 | 5, readonly CC0ModelKey[]> = {
  1: [
    'ph_rock_moss_01',
    'coast_boulder',
    'greek_ruin_brazier',
    'greek_well',
    'scots_pine',
    'china_pavilion',
    'china_stone_bridge',
    'cliff_face',
  ],
  2: [
    'sf_willow_evolveduk',
    'ph_shrub_03',
    'ph_shrub_04',
    'ph_fern_02',
    'ph_coastal_rock_01',
    'ph_tree_stump_01',
  ],
  3: [
    'ph_street_lamp_01',
    'snow_spruce',
    'alpine_spruce',
    'dwarf_pine',
    'snow_boulder',
    'palm_tall',
    'palm_young',
    'colonial_building',
    'stone_quay',
  ],
  4: ['moon_rock_01', 'moon_rock_03'],
  5: ['gothic_parapet', 'cliff_eroded', 'cliff_face', 'cliff_top_grass', 'coast_boulder', 'ph_rock_moss_01'],
};

const preloadedCC0Acts = new Set<number>();

/** Lazily preload only the CC0 GLBs needed by the specified BABEL Act (1..5). */
export function preloadActCC0Models(act: 1 | 2 | 3 | 4 | 5): void {
  if (preloadedCC0Acts.has(act)) return;
  preloadedCC0Acts.add(act);
  for (const key of ACT_CC0_PRELOAD[act]) {
    useGLTF.preload(CC0_MODEL_PATHS[key]);
  }
}

export interface CC0MaterialOptions {
  /** Subtle multiplicative color tint (preserves authored albedo map & shading). */
  tintColor?: string;
  /** Clamp roughness upward to avoid plastic sheen on stone/foliage. */
  roughnessMin?: number;
  /** Optional multiplier on material roughness. */
  roughnessScale?: number;
  /** Optional metalness override. */
  metalness?: number;
  /** Environment map reflection intensity. */
  envMapIntensity?: number;
  /** Optional emissive color tint. */
  emissive?: string;
  /** Optional emissive intensity. */
  emissiveIntensity?: number;
  /** Enable hardware alphaToCoverage on cutout foliage materials. */
  alphaToCoverage?: boolean;
  /** Override alphaTest threshold on cutout materials. */
  alphaTest?: number;
  /** Override face culling side. */
  side?: THREE.Side;
  /** Convenience: set DoubleSide for transparent or alphaTest foliage submeshes. */
  doubleSideFoliage?: boolean;
  /** Optional normalScale scalar multiplier (e.g. 1.0 preserved, 1.2 boosted). */
  normalScale?: number;
}

export interface CC0InstanceTransform {
  position: [number, number, number];
  /** Uniform or per-axis scale multiplier. If `normalizeHeight` is set, combined with `height`. */
  scale?: number | [number, number, number];
  /** Optional target height when `normalizeHeight` is set (defaults to 1). */
  height?: number;
  /** Optional XZ width multiplier relative to `height`. */
  scaleXZ?: number;
  rotationY?: number;
  tiltX?: number;
  tiltZ?: number;
  /** Optional per-instance multiplicative tint color. */
  color?: string;
}

export interface InstancedCC0GLBProps {
  url: string;
  transforms: CC0InstanceTransform[];
  /** Normalize model height to this world unit (min.y = 0). Omit to keep authored meter scale. */
  normalizeHeight?: number;
  /** Center X/Z around local origin (default true). */
  centerXZ?: boolean;
  /** Shift geometry so min.y === 0 (default true). */
  groundToZero?: boolean;
  /** Optional subtle PBR-preserving material adjustments. */
  materialOptions?: CC0MaterialOptions;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Disable frustum culling for wide instanced scatters (default true). */
  frustumCulled?: boolean;
}

export interface SingleCC0GLBProps {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  /** Normalize model height to this world unit (min.y = 0). Omit to keep authored meter scale. */
  normalizeHeight?: number;
  /** Center X/Z around local origin (default true). */
  centerXZ?: boolean;
  /** Shift geometry so min.y === 0 (default true). */
  groundToZero?: boolean;
  /** Optional subtle PBR-preserving material adjustments. */
  materialOptions?: CC0MaterialOptions;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

function cloneAndPreserveCC0Material(
  src: THREE.Material,
  opts?: CC0MaterialOptions
): THREE.Material {
  const mat = src.clone();
  if (mat instanceof THREE.MeshStandardMaterial) {
    if (opts?.tintColor) {
      mat.color.multiply(new THREE.Color(opts.tintColor));
    }
    if (opts?.roughnessScale !== undefined) {
      mat.roughness *= opts.roughnessScale;
    }
    if (opts?.roughnessMin !== undefined) {
      mat.roughness = Math.max(mat.roughness, opts.roughnessMin);
    }
    if (opts?.metalness !== undefined) {
      mat.metalness = opts.metalness;
    }
    if (opts?.envMapIntensity !== undefined) {
      mat.envMapIntensity = opts.envMapIntensity;
    }
    if (opts?.emissive) {
      mat.emissive.set(opts.emissive);
      mat.emissiveIntensity = opts.emissiveIntensity ?? 0.2;
    } else if (opts?.emissiveIntensity !== undefined) {
      mat.emissiveIntensity = opts.emissiveIntensity;
    }
    if (opts?.normalScale !== undefined && mat.normalMap) {
      mat.normalScale.multiplyScalar(opts.normalScale);
    }
    const isCutout =
      mat.alphaTest > 0 || mat.transparent || Boolean(mat.alphaMap) || Boolean(opts?.alphaTest);
    if (opts?.alphaTest !== undefined && (mat.map || mat.alphaMap)) {
      mat.alphaTest = opts.alphaTest;
    }
    if (opts?.alphaToCoverage && (isCutout || mat.alphaTest > 0)) {
      mat.alphaToCoverage = true;
      mat.transparent = false;
      if (mat.alphaTest <= 0) mat.alphaTest = 0.32;
    }
    if (opts?.side !== undefined) {
      mat.side = opts.side;
    } else if (opts?.doubleSideFoliage && isCutout) {
      mat.side = THREE.DoubleSide;
    }
    // Guarantee crisp mip filtering on authored textures
    for (const tex of [
      mat.map,
      mat.normalMap,
      mat.roughnessMap,
      mat.metalnessMap,
      mat.aoMap,
      mat.emissiveMap,
    ]) {
      if (tex) tex.anisotropy = Math.max(tex.anisotropy || 1, 8);
    }
    mat.needsUpdate = true;
  } else {
    if (opts?.side !== undefined) mat.side = opts.side;
    if (opts?.alphaTest !== undefined) mat.alphaTest = opts.alphaTest;
    mat.needsUpdate = true;
  }
  return mat;
}

function mergeGeometriesByMaterial(
  collected: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }>
): Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> {
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const item of collected) {
    let list = groups.get(item.mat);
    if (!list) {
      list = [];
      groups.set(item.mat, list);
    }
    list.push(item.geo);
  }

  const out: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  for (const [mat, geos] of groups.entries()) {
    if (geos.length === 1) {
      out.push({ geo: geos[0], mat });
      continue;
    }
    const temps: THREE.BufferGeometry[] = [];
    try {
      // Find shared vertex attributes across the material batch so mergeGeometries succeeds cleanly
      let commonAttrs: Set<string> | null = null;
      for (const g of geos) {
        const nonIdx = g.index ? g.toNonIndexed() : g.clone();
        // Convert quantized integer attributes (e.g. KHR_mesh_quantization) to Float32 before merging
        for (const attrName of Object.keys(nonIdx.attributes)) {
          const attr = nonIdx.attributes[attrName];
          if (attr instanceof THREE.BufferAttribute && !(attr.array instanceof Float32Array)) {
            const arr = new Float32Array(attr.count * attr.itemSize);
            for (let i = 0; i < attr.count; i++) {
              arr[i * attr.itemSize] = attr.getX(i);
              if (attr.itemSize > 1) arr[i * attr.itemSize + 1] = attr.getY(i);
              if (attr.itemSize > 2) arr[i * attr.itemSize + 2] = attr.getZ(i);
              if (attr.itemSize > 3) arr[i * attr.itemSize + 3] = attr.getW(i);
            }
            nonIdx.setAttribute(attrName, new THREE.BufferAttribute(arr, attr.itemSize));
          }
        }
        temps.push(nonIdx);
        const keys = new Set(Object.keys(nonIdx.attributes));
        if (commonAttrs === null) {
          commonAttrs = keys;
        } else {
          for (const k of Array.from(commonAttrs)) {
            if (!keys.has(k)) commonAttrs.delete(k);
          }
        }
      }
      if (commonAttrs && commonAttrs.has('position')) {
        for (const t of temps) {
          for (const k of Object.keys(t.attributes)) {
            if (!commonAttrs.has(k)) t.deleteAttribute(k);
          }
        }
        const merged = mergeGeometries(temps, false);
        for (const t of temps) t.dispose();
        if (merged) {
          for (const g of geos) g.dispose();
          if (!merged.attributes.normal) merged.computeVertexNormals();
          out.push({ geo: merged, mat });
          continue;
        }
      } else {
        for (const t of temps) t.dispose();
      }
    } catch {
      for (const t of temps) t.dispose();
    }
    // Safe fallback if attribute mismatch prevented merging
    for (const g of geos) out.push({ geo: g, mat });
  }
  return out;
}

function buildNormalizedCC0Submeshes(
  scene: THREE.Group | THREE.Object3D,
  normalizeHeight: number | undefined,
  centerXZ: boolean,
  groundToZero: boolean,
  materialOptions?: CC0MaterialOptions
): { submeshes: NormalizedSubmesh[]; disposables: Array<{ dispose: () => void }> } {
  scene.updateMatrixWorld(true);
  const rootInv = scene.matrixWorld.clone().invert();
  const collected: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  const combinedBox = new THREE.Box3();

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
    const baseMat = matList[0];
    if (!baseMat) return;
    const geo = obj.geometry.clone();
    // Dequantize POSITION/NORMAL if KHR_mesh_quantization stored Int16/Int8 arrays before applyMatrix4
    for (const attrName of ['position', 'normal']) {
      const attr = geo.attributes[attrName];
      if (attr && !(attr.array instanceof Float32Array)) {
        const arr = new Float32Array(attr.count * attr.itemSize);
        for (let i = 0; i < attr.count; i++) {
          arr[i * attr.itemSize] = attr.getX(i);
          if (attr.itemSize > 1) arr[i * attr.itemSize + 1] = attr.getY(i);
          if (attr.itemSize > 2) arr[i * attr.itemSize + 2] = attr.getZ(i);
        }
        geo.setAttribute(attrName, new THREE.BufferAttribute(arr, attr.itemSize));
      }
    }
    const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
    geo.applyMatrix4(relMat);
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    geo.computeBoundingBox();
    if (geo.boundingBox && isFinite(geo.boundingBox.min.y) && isFinite(geo.boundingBox.max.y)) {
      combinedBox.union(geo.boundingBox);
    }
    collected.push({ geo, mat: baseMat });
  });

  // Merge meshes sharing the same material (collapses e.g. 181 snow_spruce meshes -> 3 draw calls!)
  const batched = mergeGeometriesByMaterial(collected);

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!combinedBox.isEmpty()) {
    combinedBox.getSize(size);
    combinedBox.getCenter(center);
  }
  const offsetX = centerXZ && isFinite(center.x) ? -center.x : 0;
  const offsetY = groundToZero && isFinite(combinedBox.min.y) ? -combinedBox.min.y : 0;
  const offsetZ = centerXZ && isFinite(center.z) ? -center.z : 0;
  const safeH = size.y > 1e-4 && isFinite(size.y) ? size.y : 1;
  const scaleFactor = normalizeHeight !== undefined && normalizeHeight > 0 ? normalizeHeight / safeH : 1;

  const submeshes: NormalizedSubmesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  for (const item of batched) {
    const geo = item.geo;
    if (offsetX !== 0 || offsetY !== 0 || offsetZ !== 0) {
      geo.translate(offsetX, offsetY, offsetZ);
    }
    if (scaleFactor !== 1) {
      geo.scale(scaleFactor, scaleFactor, scaleFactor);
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    disposables.push(geo);

    const mat = cloneAndPreserveCC0Material(item.mat, materialOptions);
    disposables.push(mat);
    submeshes.push({ geometry: geo, material: mat });
  }

  return { submeshes, disposables };
}

const InstancedCC0GLBInner: React.FC<InstancedCC0GLBProps> = ({
  url,
  transforms,
  normalizeHeight,
  centerXZ = true,
  groundToZero = true,
  materialOptions,
  castShadow = false,
  receiveShadow = true,
  frustumCulled = false,
}) => {
  const gltf = useGLTF(url);
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);

  const { submeshes, disposables } = useMemo(
    () =>
      buildNormalizedCC0Submeshes(
        gltf.scene,
        normalizeHeight,
        centerXZ,
        groundToZero,
        materialOptions
      ),
    [
      gltf.scene,
      normalizeHeight,
      centerXZ,
      groundToZero,
      materialOptions?.tintColor,
      materialOptions?.roughnessMin,
      materialOptions?.roughnessScale,
      materialOptions?.metalness,
      materialOptions?.envMapIntensity,
      materialOptions?.emissive,
      materialOptions?.emissiveIntensity,
      materialOptions?.alphaToCoverage,
      materialOptions?.alphaTest,
      materialOptions?.side,
      materialOptions?.doubleSideFoliage,
      materialOptions?.normalScale,
    ]
  );

  useDispose(disposables);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const hasColors = transforms.some((tf) => Boolean(tf.color));

    for (let s = 0; s < submeshes.length; s++) {
      const im = meshRefs.current[s];
      if (!im) continue;
      for (let i = 0; i < transforms.length; i++) {
        const tf = transforms[i];
        dummy.position.set(tf.position[0], tf.position[1], tf.position[2]);
        dummy.rotation.set(tf.tiltX ?? 0, tf.rotationY ?? 0, tf.tiltZ ?? 0);

        if (Array.isArray(tf.scale)) {
          dummy.scale.set(tf.scale[0], tf.scale[1], tf.scale[2]);
        } else if (tf.height !== undefined) {
          const xz = tf.scaleXZ ?? 1;
          const mult = tf.scale ?? 1;
          dummy.scale.set(tf.height * xz * mult, tf.height * mult, tf.height * xz * mult);
        } else {
          const sc = tf.scale ?? 1;
          const xz = tf.scaleXZ ?? 1;
          dummy.scale.set(sc * xz, sc, sc * xz);
        }
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);

        if (hasColors) {
          if (tf.color) tmpColor.set(tf.color);
          else tmpColor.setRGB(1, 1, 1);
          im.setColorAt(i, tmpColor);
        }
      }
      im.count = transforms.length;
      im.instanceMatrix.needsUpdate = true;
      if (hasColors && im.instanceColor) {
        im.instanceColor.needsUpdate = true;
      }
    }
  }, [submeshes, transforms]);

  if (transforms.length === 0) return null;

  return (
    <group>
      {submeshes.map((sm, idx) => (
        <instancedMesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          args={[sm.geometry, sm.material, transforms.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={frustumCulled}
        />
      ))}
    </group>
  );
};

/**
 * GPU-instanced real CC0 GLB renderer (3DAssets.dev / Poly Haven).
 * Preserves authored PBR maps, normals, roughness, AO, alpha cutouts & vertex colors.
 */
export const InstancedCC0GLB: React.FC<InstancedCC0GLBProps> = (props) => (
  <React.Suspense fallback={null}>
    <InstancedCC0GLBInner {...props} />
  </React.Suspense>
);

const SingleCC0GLBInner: React.FC<SingleCC0GLBProps> = ({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  normalizeHeight,
  centerXZ = true,
  groundToZero = true,
  materialOptions,
  castShadow = false,
  receiveShadow = true,
}) => {
  const gltf = useGLTF(url);

  const { submeshes, disposables } = useMemo(
    () =>
      buildNormalizedCC0Submeshes(
        gltf.scene,
        normalizeHeight,
        centerXZ,
        groundToZero,
        materialOptions
      ),
    [
      gltf.scene,
      normalizeHeight,
      centerXZ,
      groundToZero,
      materialOptions?.tintColor,
      materialOptions?.roughnessMin,
      materialOptions?.roughnessScale,
      materialOptions?.metalness,
      materialOptions?.envMapIntensity,
      materialOptions?.emissive,
      materialOptions?.emissiveIntensity,
      materialOptions?.alphaToCoverage,
      materialOptions?.alphaTest,
      materialOptions?.side,
      materialOptions?.doubleSideFoliage,
      materialOptions?.normalScale,
    ]
  );

  useDispose(disposables);

  const scaleVec: [number, number, number] = Array.isArray(scale)
    ? scale
    : [scale, scale, scale];

  return (
    <group position={position} rotation={rotation} scale={scaleVec}>
      {submeshes.map((sm, idx) => (
        <mesh
          key={idx}
          geometry={sm.geometry}
          material={sm.material}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        />
      ))}
    </group>
  );
};

/**
 * Single real CC0 GLB hero landmark renderer (3DAssets.dev / Poly Haven).
 * Preserves authored PBR maps, normals, roughness, AO, alpha cutouts & vertex colors.
 */
export const SingleCC0GLB: React.FC<SingleCC0GLBProps> = (props) => (
  <React.Suspense fallback={null}>
    <SingleCC0GLBInner {...props} />
  </React.Suspense>
);
