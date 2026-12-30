import { useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { getProceduralPBRSuite } from './pbrTextures';

export const FORMA_MODEL_PATHS = {
  // Existing spiral spine & sanctuary assets
  sanctuaryDome: '/models/heaven_sanctuary_dome.glb',
  specimenA: '/models/armillary_specimen_a.glb',
  specimenB: '/models/armillary_specimen_b.glb',
  specimenC: '/models/armillary_specimen_c.glb',
  observatory: '/models/celestial_observatory.glb',
  pavilion: '/models/travertine_pavilion.glb',
  satellite: '/models/orbital_satellite.glb',

  // 20F Hero Assets — Batch 1 (10F / 12F / 17F detail cliff)
  locomotive10f: '/models/20f/10f_locomotive.glb',
  artdecoCrown12f: '/models/20f/12f_artdeco_crown.glb',
  greenLantern12f: '/models/20f/12f_green_lantern.glb',
  gothicTower17f: '/models/20f/17f_gothic_tower.glb',
  escherStair17f: '/models/20f/17f_escher_stair.glb',

  // 20F Hero Assets — Batch 2 (Act I / II / IV / Portal landmarks)
  triremeHull1f: '/models/20f/1f_trireme_hull.glb',
  myojinTorii5f: '/models/20f/5f_myojin_torii.glb',
  lighthouseLantern8f: '/models/20f/8f_lighthouse_lantern.glb',
  verneRocket14f: '/models/20f/14f_verne_rocket.glb',
  portalArchRelief: '/models/20f/portal_arch_relief.glb',
} as const;

export type FormaModelKey = keyof typeof FORMA_MODEL_PATHS;

const STARTUP_PRELOAD_PATHS = [
  FORMA_MODEL_PATHS.pavilion,
  FORMA_MODEL_PATHS.specimenA,
  FORMA_MODEL_PATHS.specimenB,
  FORMA_MODEL_PATHS.specimenC,
  FORMA_MODEL_PATHS.observatory,
] as const;

STARTUP_PRELOAD_PATHS.forEach((path) => {
  useGLTF.preload(path);
});

const preloadedGroups = new Set<string>();

function preloadOnce(groupKey: string, paths: readonly string[]): void {
  if (preloadedGroups.has(groupKey)) return;
  preloadedGroups.add(groupKey);
  paths.forEach((path) => {
    useGLTF.preload(path);
  });
}

export function preloadUpperFormaModels(): void {
  preloadOnce('upper', [
    FORMA_MODEL_PATHS.sanctuaryDome,
    FORMA_MODEL_PATHS.satellite,
  ]);
}

/** Lazy tier-based preloading by Act (1..5) so initial startup stays lean. */
export function preloadActFormaModels(act: 1 | 2 | 3 | 4 | 5): void {
  switch (act) {
    case 1:
      preloadOnce('act1', [FORMA_MODEL_PATHS.triremeHull1f, FORMA_MODEL_PATHS.portalArchRelief]);
      break;
    case 2:
      preloadOnce('act2', [
        FORMA_MODEL_PATHS.myojinTorii5f,
        FORMA_MODEL_PATHS.lighthouseLantern8f,
        FORMA_MODEL_PATHS.portalArchRelief,
      ]);
      break;
    case 3:
      preloadOnce('act3', [
        FORMA_MODEL_PATHS.locomotive10f,
        FORMA_MODEL_PATHS.artdecoCrown12f,
        FORMA_MODEL_PATHS.greenLantern12f,
        FORMA_MODEL_PATHS.portalArchRelief,
      ]);
      break;
    case 4:
      preloadOnce('act4', [FORMA_MODEL_PATHS.verneRocket14f, FORMA_MODEL_PATHS.portalArchRelief]);
      break;
    case 5:
      preloadOnce('act5', [
        FORMA_MODEL_PATHS.gothicTower17f,
        FORMA_MODEL_PATHS.escherStair17f,
        FORMA_MODEL_PATHS.sanctuaryDome,
      ]);
      break;
  }
}

/** Convenience helper to preload a floor's associated Act hero models lazily. */
export function preloadFloorFormaModels(floorNumber: number): void {
  const clamped = Math.max(1, Math.min(20, Math.round(floorNumber)));
  const act = Math.ceil(clamped / 4) as 1 | 2 | 3 | 4 | 5;
  preloadActFormaModels(act);
}

/**
 * Shared enhanced template cache keyed by (raw gltf.scene) -> (`${url}::${tintHex ?? ''}` -> THREE.Group).
 * Computing box-projected UVs and PBR materials once per template lets all 27 specimens and 10
 * observatories share GPU geometries and read-only materials via lightweight object clones.
 */
const enhancedTemplateCache = new WeakMap<THREE.Object3D, Map<string, THREE.Group>>();

export interface EnhancedGLTFOptions {
  /** Optional subtle color tint multiplied onto stone/wood surfaces (e.g. underwater patina). */
  tintHex?: string;
}

/**
 * Generates clean triplanar box-projected UV coordinates for CAD GLB meshes
 * that were exported without TEXCOORD_0 so multi-channel PBR maps tile naturally.
 */
function ensureBoxProjectedUVs(
  geometry: THREE.BufferGeometry,
  uvScale = 0.42,
  force = false
): THREE.BufferGeometry {
  if (geometry.attributes.uv && !force) return geometry;
  const pos = geometry.attributes.position;
  if (!pos) return geometry;

  const cloned = geometry.clone();
  if (!cloned.attributes.normal) {
    cloned.computeVertexNormals();
  }
  const norm = cloned.attributes.normal;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * uvScale;
      v = pz * uvScale;
    } else if (nx >= ny && nx >= nz) {
      u = pz * uvScale;
      v = py * uvScale;
    } else {
      u = px * uvScale;
      v = py * uvScale;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  cloned.setAttribute('uv', uvAttr);
  // Three.js 0.169 samples aoMap from uv1
  if (!cloned.attributes.uv1) {
    cloned.setAttribute('uv1', new THREE.BufferAttribute(uvs.slice(), 2));
  }
  return cloned;
}

function getOrBuildEnhancedTemplate(
  scene: THREE.Object3D,
  url: string,
  pbr: ReturnType<typeof getProceduralPBRSuite>,
  tintHex?: string
): THREE.Group {
  let byVariant = enhancedTemplateCache.get(scene);
  if (!byVariant) {
    byVariant = new Map<string, THREE.Group>();
    enhancedTemplateCache.set(scene, byVariant);
  }
  const cacheKey = `${url}::${tintHex ?? ''}`;
  const cached = byVariant.get(cacheKey);
  if (cached) return cached;

  const isSanctuaryDome = url.includes('heaven_sanctuary_dome');
  const isObservatory = url.includes('celestial_observatory');
  const is20fAsset = url.includes('/models/20f/');
  const isLocomotive10f = url.includes('10f_locomotive');
  const isArtDeco12f = url.includes('12f_artdeco_crown');
  const isVerneRocket14f = url.includes('14f_verne_rocket');
  const isGothicTower17f = url.includes('17f_gothic_tower');
  const isLighthouse8f = url.includes('8f_lighthouse_lantern');
  const template = scene.clone(true) as THREE.Group;
  const tint = tintHex ? new THREE.Color(tintHex) : null;

  template.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const srcMat = obj.material;
    if (!srcMat) return;

    // Force seam-free triplanar UVs (0.72 on hero pedestals/pavilions; 0.36 on sanctuary dome; 0.55 on 20F landmarks)
    const uvScale = isSanctuaryDome ? 0.36 : is20fAsset ? 0.55 : 0.72;
    obj.geometry = ensureBoxProjectedUVs(obj.geometry, uvScale, true);
    const nodeName = (obj.name || '').toLowerCase();
    if (isObservatory && nodeName.includes('corbels')) {
      // Hide underside wedge bracket stub that peeks below terrace soffit on 1F & 9F overhead shots
      obj.visible = false;
      return;
    }
    let isDomeRoof = isSanctuaryDome && nodeName.includes('dome_shell');
    const suppressSanctuaryWallShadow =
      isSanctuaryDome &&
      (nodeName.includes('balustrade') || nodeName.includes('dome_shell') || nodeName.includes('drum_wall'));

    let isTransparentOrGlow = false;
    const mats = Array.isArray(srcMat) ? srcMat : [srcMat];
    const clonedMats = mats.map((m) => {
      const mat = m.clone();
      if (mat instanceof THREE.MeshStandardMaterial) {
        const name = (mat.name || '').toLowerCase();
        const isGlowSlot =
          name.includes('oculus_glow') ||
          name.includes('beacon_glow') ||
          name.includes('window_glow') ||
          name.includes('lantern_glow');

        if (name.includes('oculus_glow')) {
          mat.emissiveIntensity = 1.35;
          mat.toneMapped = false;
          isTransparentOrGlow = true;
        } else if (isGlowSlot) {
          // Preserve authored emissive color (e.g. emerald green beacon, warm amber windows/headlight)
          if (mat.emissive.getHex() === 0x000000) {
            mat.emissive.copy(mat.color);
          }
          mat.emissiveIntensity = name.includes('beacon_glow') ? 2.1 : 1.55;
          mat.roughness = 0.16;
          mat.metalness = 0.05;
          mat.toneMapped = false;
          isTransparentOrGlow = true;
        } else if (name.includes('green_glass')) {
          mat.color.set('#A8F8C6');
          mat.emissive.set('#14D86A');
          mat.emissiveIntensity = 0.28;
          mat.roughness = 0.05;
          mat.metalness = 0.22;
          mat.transparent = true;
          mat.opacity = 0.28;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mat.envMapIntensity = 2.6;
          isTransparentOrGlow = true;
        } else if (
          name.includes('quartz') ||
          name.includes('glass') ||
          name.includes('lens')
        ) {
          mat.color.set('#FFFDF5');
          mat.emissive.set('#FFE8B8');
          mat.emissiveIntensity = 0.22;
          mat.roughness = 0.03;
          mat.metalness = 0.35;
          mat.transparent = true;
          mat.opacity = 0.28;
          mat.depthWrite = false;
          mat.envMapIntensity = 3.5;
          isTransparentOrGlow = true;
        } else if (name.includes('vermilion')) {
          // Preserve vermilion Torii lacquer tint while adding subtle oak grain relief
          mat.normalMap = pbr.oakNormal;
          mat.normalScale = new THREE.Vector2(0.24, 0.24);
          mat.roughnessMap = pbr.plasterRoughness;
          mat.roughness = 0.48;
          mat.metalness = 0.06;
          mat.envMapIntensity = 0.65;
        } else if (name.includes('verdigris') || name.includes('copper')) {
          if (isLighthouse8f) {
            mat.normalMap = pbr.metalWearNormal;
            mat.normalScale = new THREE.Vector2(0.36, 0.36);
            mat.roughnessMap = pbr.metalWearRoughness;
            mat.roughness = 0.44;
            mat.metalness = 0.60;
            mat.envMapIntensity = 1.0;
          } else {
            mat.normalMap = pbr.plasterNormal;
            mat.normalScale = new THREE.Vector2(0.32, 0.32);
            mat.roughnessMap = pbr.brassRoughness;
            mat.roughness = 0.46;
            mat.metalness = 0.56;
            mat.envMapIntensity = 0.95;
          }
        } else if (name.includes('iron') || name.includes('steel')) {
          if (isVerneRocket14f) {
            // Hammered riveted copper/iron cannon-shell sheen
            mat.normalMap = pbr.metalWearNormal;
            mat.normalScale = new THREE.Vector2(0.48, 0.48);
            mat.roughnessMap = pbr.metalWearRoughness;
            mat.roughness = 0.40;
            mat.metalness = 0.80;
            mat.envMapIntensity = 1.18;
          } else if (isLocomotive10f) {
            // Moonlight-catching riveted iron boiler & polished steel rods
            mat.normalMap = pbr.metalWearNormal;
            mat.normalScale = new THREE.Vector2(0.34, 0.34);
            mat.roughnessMap = pbr.metalWearRoughness;
            mat.roughness = name.includes('steel') ? 0.30 : 0.42;
            mat.metalness = name.includes('steel') ? 0.88 : 0.78;
            mat.envMapIntensity = name.includes('steel') ? 1.28 : 1.05;
          } else if (isLighthouse8f) {
            mat.normalMap = pbr.metalWearNormal;
            mat.normalScale = new THREE.Vector2(0.30, 0.30);
            mat.roughnessMap = pbr.metalWearRoughness;
            mat.roughness = 0.46;
            mat.metalness = 0.74;
            mat.envMapIntensity = 0.95;
          } else {
            mat.normalMap = pbr.brassNormal;
            mat.normalScale = new THREE.Vector2(0.22, 0.22);
            mat.roughnessMap = pbr.basaltRoughness;
            mat.roughness = name.includes('steel') ? 0.34 : 0.46;
            mat.metalness = name.includes('steel') ? 0.86 : 0.72;
            mat.envMapIntensity = name.includes('steel') ? 1.15 : 0.88;
          }
        } else if (
          nodeName.includes('lectern_oak') ||
          name.includes('oak') ||
          name.includes('wood')
        ) {
          const isSanctuaryOak =
            isSanctuaryDome && (nodeName.includes('lectern_oak') || name.includes('oak_lectern'));
          mat.map = is20fAsset ? null : pbr.oakAlbedo;
          mat.normalMap = pbr.oakNormal;
          mat.normalScale = new THREE.Vector2(isSanctuaryDome ? 0.55 : 0.85, isSanctuaryDome ? 0.55 : 0.85);
          mat.roughnessMap = pbr.oakRoughness;
          mat.aoMap = pbr.oakAO;
          mat.aoMapIntensity = isSanctuaryOak ? 0.52 : 0.48;
          mat.roughness = isSanctuaryOak ? 0.78 : 0.84;
          mat.metalness = 0.04;
          mat.envMapIntensity = isSanctuaryOak ? 0.55 : 0.68;
          if (!is20fAsset) {
            mat.color.set(isSanctuaryOak ? '#8B6239' : '#FFFFFF');
          }
        } else if (
          name.includes('travertine') ||
          name.includes('limestone') ||
          name.includes('marble') ||
          name.includes('alabaster') ||
          name.includes('rotunda_floor')
        ) {
          mat.map = pbr.travertineAlbedo;
          mat.normalMap = pbr.travertineNormal;
          mat.normalScale = new THREE.Vector2(isSanctuaryDome ? 0.24 : 0.32, isSanctuaryDome ? 0.24 : 0.32);
          mat.roughnessMap = pbr.travertineRoughness;
          mat.aoMap = pbr.travertineAO;
          mat.aoMapIntensity = 0.52;
          mat.roughness = 1.0;
          mat.metalness = 0.02;
          mat.envMapIntensity = 0.55;
          // Ground 20F sanctuary rotunda floor so cast shadows & sunlit pools read crisply
          if (isSanctuaryDome && (name.includes('rotunda_floor') || name.includes('travertine_floor'))) {
            mat.normalScale = new THREE.Vector2(0.38, 0.38);
            mat.aoMapIntensity = 0.58;
            mat.roughness = 0.96;
            mat.color.set('#DFD8CA');
          } else if (
            isSanctuaryDome &&
            (nodeName.includes('pedestal') ||
              nodeName.includes('lectern_dais') ||
              nodeName.includes('lectern_pillar'))
          ) {
            mat.map = pbr.travertineAlbedo;
            mat.normalMap = pbr.travertineNormal;
            mat.normalScale = new THREE.Vector2(0.46, 0.46);
            mat.roughnessMap = pbr.travertineRoughness;
            mat.aoMap = pbr.travertineAO;
            mat.aoMapIntensity = 0.64;
            mat.roughness = 0.90;
            mat.color.set('#F0EAE0');
          } else if (isSanctuaryDome && name.includes('travertine')) {
            // Luminous honed limestone with real mineral normal relief + coffer AO depth
            const isCofferOrRib = nodeName.includes('dome_ribs') || nodeName.includes('dome_coffer');
            mat.map = null;
            mat.normalMap = pbr.travertineNormal;
            mat.normalScale = new THREE.Vector2(isCofferOrRib ? 0.18 : 0.26, isCofferOrRib ? 0.18 : 0.26);
            mat.roughnessMap = pbr.travertineRoughness;
            mat.aoMap = pbr.travertineAO;
            mat.aoMapIntensity = nodeName.includes('dome_coffer') ? 0.72 : 0.54;
            mat.roughness = 0.88;
            mat.color.set(isCofferOrRib ? '#FAF7F0' : '#EFE9DE');
          } else if (isObservatory) {
            // Keep elevated observatory terrace underside pale honed limestone (prevents peach/wood tint on 1F & 9F)
            mat.map = null;
            mat.normalScale = new THREE.Vector2(0.24, 0.24);
            mat.roughness = 0.92;
            mat.envMapIntensity = 0.16;
            mat.color.set('#E6E4DF');
          } else if (isArtDeco12f) {
            // Subtle granite/limestone mineral relief on Art Deco setback tiers
            mat.normalMap = pbr.graniteTileNormal;
            mat.normalScale = new THREE.Vector2(0.38, 0.38);
            mat.roughnessMap = pbr.graniteTileRoughness;
            mat.aoMapIntensity = 0.48;
            mat.roughness = 0.86;
          } else if (isLighthouse8f) {
            // Sea-weathered painted masonry relief on lighthouse balcony & dado
            mat.normalMap = pbr.concreteWallNormal;
            mat.normalScale = new THREE.Vector2(0.42, 0.42);
            mat.roughnessMap = pbr.concreteWallRoughness;
            mat.aoMapIntensity = 0.50;
            mat.roughness = 0.90;
          } else if (is20fAsset) {
            // Preserve each 20F landmark's authored stone value while layering travertine grain
            mat.normalScale = new THREE.Vector2(0.42, 0.42);
            mat.aoMapIntensity = 0.45;
            mat.roughness = 0.88;
          } else {
            // Apply full porous Roman travertine uniformly across upper specimen pedestal tiers
            mat.normalScale = new THREE.Vector2(0.68, 0.68);
            mat.aoMapIntensity = 0.50;
            mat.roughness = 0.94;
            mat.color.set('#EAE3D5');
          }
        } else if (
          name.includes('plaster') ||
          name.includes('ivory') ||
          name.includes('ceramic')
        ) {
          if (name.includes('plaster_dome')) isDomeRoof = true;
          if (isDomeRoof) mat.side = THREE.DoubleSide;
          const isDrumWall = isSanctuaryDome && nodeName.includes('drum_wall');
          mat.map = isDrumWall ? pbr.travertineAlbedo : isSanctuaryDome ? null : pbr.plasterAlbedo;
          mat.normalMap = isDrumWall ? pbr.travertineNormal : pbr.plasterNormal;
          mat.normalScale = new THREE.Vector2(
            isDrumWall ? 0.34 : isDomeRoof ? 0.26 : isSanctuaryDome ? 0.16 : 0.45,
            isDrumWall ? 0.34 : isDomeRoof ? 0.26 : isSanctuaryDome ? 0.16 : 0.45
          );
          mat.roughnessMap = isDrumWall ? pbr.travertineRoughness : pbr.plasterRoughness;
          mat.aoMap = isDrumWall ? pbr.travertineAO : pbr.plasterAO;
          mat.aoMapIntensity = isDomeRoof ? 0.62 : isDrumWall ? 0.52 : 0.45;
          mat.roughness = isSanctuaryDome ? 0.88 : 1.0;
          mat.metalness = 0.0;
          mat.envMapIntensity = 0.46;
          if (!is20fAsset) {
            mat.color.setHex(
              isDomeRoof ? 0xcabfaa : isDrumWall ? 0xf2ede3 : isSanctuaryDome ? 0xf6f3ec : 0xffffff
            );
          }
        } else if (name.includes('brass') || name.includes('gold') || name.includes('bronze')) {
          const isWeatheredHeroMetal = isVerneRocket14f || isLocomotive10f || isLighthouse8f;
          // Omit directional albedo/normal UV streaking on sanctuary & 20F small turned brass/bronze fittings
          const keepSmoothMetal = isSanctuaryDome || is20fAsset;
          mat.map = keepSmoothMetal ? null : pbr.brassAlbedo;
          mat.normalMap = isWeatheredHeroMetal
            ? pbr.metalWearNormal
            : keepSmoothMetal
              ? null
              : pbr.brassNormal;
          mat.normalScale = new THREE.Vector2(
            isWeatheredHeroMetal ? 0.18 : 0.68,
            isWeatheredHeroMetal ? 0.18 : 0.68
          );
          mat.roughnessMap = isWeatheredHeroMetal ? pbr.metalWearRoughness : pbr.brassRoughness;
          mat.roughness = isSanctuaryDome ? 0.28 : is20fAsset ? 0.28 : 0.92;
          mat.metalness = 0.90;
          mat.envMapIntensity = isWeatheredHeroMetal ? 1.32 : 1.25;
          if (isSanctuaryDome) {
            mat.color.set('#C9A255');
          } else if (!is20fAsset) {
            mat.color.set('#FFFFFF');
          }
        } else if (
          name.includes('basalt') ||
          name.includes('slate') ||
          name.includes('lunar') ||
          name.includes('coal')
        ) {
          if (isGothicTower17f) {
            // Weathered Prague Gothic masonry & slate relief
            mat.map = null;
            mat.normalMap = pbr.concreteWallNormal;
            mat.normalScale = new THREE.Vector2(0.54, 0.54);
            mat.roughnessMap = pbr.concreteWallRoughness;
            mat.aoMap = pbr.basaltAO;
            mat.aoMapIntensity = 0.54;
            mat.roughness = name.includes('roof') ? 0.64 : 0.90;
            mat.metalness = name.includes('roof') ? 0.22 : 0.06;
            mat.envMapIntensity = name.includes('roof') ? 0.68 : 0.52;
          } else {
            mat.map = is20fAsset ? null : pbr.basaltAlbedo;
            mat.normalMap = pbr.basaltNormal;
            mat.normalScale = new THREE.Vector2(is20fAsset ? 0.48 : 0.95, is20fAsset ? 0.48 : 0.95);
            mat.roughnessMap = pbr.basaltRoughness;
            mat.aoMap = pbr.basaltAO;
            mat.aoMapIntensity = is20fAsset ? 0.45 : 0.50;
            mat.roughness = name.includes('lacquer') ? 0.42 : name.includes('roof') ? 0.58 : 0.92;
            mat.metalness = name.includes('solar') ? 0.35 : name.includes('lacquer') ? 0.28 : name.includes('roof') ? 0.22 : 0.06;
            mat.envMapIntensity = name.includes('lacquer') ? 0.72 : 0.55;
            if (!is20fAsset) {
              mat.color.setHex(name.includes('solar') ? 0x6f849c : 0xffffff);
            }
          }
        } else if (name.includes('codex_pages') || name.includes('paper')) {
          mat.map = pbr.printedPageAlbedo;
          mat.roughnessMap = pbr.plasterRoughness;
          mat.roughness = 1.0;
          mat.metalness = 0.0;
          mat.color.setHex(0xffffff);
        }

        if (tint && !isGlowSlot) {
          mat.color.lerp(tint, 0.58);
        }

        mat.needsUpdate = true;
      }
      return mat;
    });

    obj.castShadow = !isTransparentOrGlow && !isDomeRoof && !suppressSanctuaryWallShadow;
    obj.receiveShadow = !isTransparentOrGlow;
    obj.material = Array.isArray(srcMat) ? clonedMats : clonedMats[0];
  });

  byVariant.set(cacheKey, template);
  return template;
}

export function useEnhancedGLTF(url: string, options?: EnhancedGLTFOptions): THREE.Group {
  const { scene } = useGLTF(url);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const tintHex = options?.tintHex;

  return useMemo(() => {
    const template = getOrBuildEnhancedTemplate(scene, url, pbr, tintHex);
    return template.clone(true) as THREE.Group;
  }, [scene, url, pbr, tintHex]);
}
