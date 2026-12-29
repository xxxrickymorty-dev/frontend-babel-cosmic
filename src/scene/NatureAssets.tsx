import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
