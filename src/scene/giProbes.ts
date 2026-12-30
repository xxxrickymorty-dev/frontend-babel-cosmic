import * as THREE from 'three';

export interface SampledGI {
  skyVis: number;
  sunVis: number;
  giR: number;
  giG: number;
  giB: number;
}

export interface CorridorProbeGrid {
  rMin: number;
  rMax: number;
  yMin: number;
  yMax: number;
  nr: number;
  ny: number;
  stairRadius: number;
  layout: string;
  data: number[];
}

export interface CofferOcclusionTier {
  tier: number;
  radius: number;
  y: number;
  rimSkyVis: number;
  midSkyVis: number;
  recessSkyVis: number;
  warmBounceRGB: [number, number, number];
}

export interface SanctuaryProbeGrid {
  rMin: number;
  rMax: number;
  yMin: number;
  yMax: number;
  nr: number;
  ny: number;
  na: number;
  floorY: number;
  layout: string;
  cofferOcclusion: CofferOcclusionTier[];
  data: number[];
}

export interface GIProbeData {
  version: number;
  bounces: number;
  generator: string;
  corridor: CorridorProbeGrid;
  sanctuary: SanctuaryProbeGrid;
}

export interface GIShaderOptions {
  /** Strength of indirect sky-visibility darkening inside recesses (default: 0.45) */
  aoStrength?: number;
  /** Strength of baked 2-bounce warm/cool diffuse GI tint (default: 0.28) */
  giStrength?: number;
  /** Local vertical floor Y offset for sanctuary mode (default: 199.5, i.e., 19 * 10.5) */
  floorBaseY?: number;
  /** Optional custom cache key suffix */
  cacheKey?: string;
}

const DEFAULT_SAMPLE: SampledGI = { skyVis: 0.72, sunVis: 0.5, giR: 0.35, giG: 0.33, giB: 0.3 };

let cachedData: GIProbeData | null = null;
let loadPromise: Promise<GIProbeData | null> | null = null;
let corridorTex: THREE.DataTexture | null = null;
let sanctuaryTex: THREE.DataTexture | null = null;

export const GI_PROBE_STATUS = {
  loaded: false,
  corridorProbes: 0,
  sanctuaryProbes: 0,
};

const sharedUniforms = {
  uGICorridorTex: { value: null as THREE.DataTexture | null },
  uGISanctuaryTex: { value: null as THREE.DataTexture | null },
  uGILoaded: { value: 0.0 },
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function packCorridorDataTexture(grid: CorridorProbeGrid): THREE.DataTexture {
  const bytes = new Uint8Array(grid.nr * grid.ny * 4);
  for (let i = 0; i < grid.nr * grid.ny; i++) {
    const src = i * 5;
    const dst = i * 4;
    // RGBA = (giR, giG, giB, skyVis)
    bytes[dst] = Math.round(clamp01(grid.data[src + 2]) * 255);
    bytes[dst + 1] = Math.round(clamp01(grid.data[src + 3]) * 255);
    bytes[dst + 2] = Math.round(clamp01(grid.data[src + 4]) * 255);
    bytes[dst + 3] = Math.round(clamp01(grid.data[src]) * 255);
  }
  const tex = new THREE.DataTexture(bytes, grid.nr, grid.ny, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function packSanctuaryDataTexture(grid: SanctuaryProbeGrid): THREE.DataTexture {
  // Collapse azimuth into a smooth (nr x ny) texture storing average skyVis & warm bounce
  // (Full 3D azimuth lookup remains available on CPU via sampleSanctuaryGI)
  const bytes = new Uint8Array(grid.nr * grid.ny * 4);
  for (let iy = 0; iy < grid.ny; iy++) {
    for (let ir = 0; ir < grid.nr; ir++) {
      let sv = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ia = 0; ia < grid.na; ia++) {
        const src = ((ia * grid.ny + iy) * grid.nr + ir) * 5;
        sv += grid.data[src];
        r += grid.data[src + 2];
        g += grid.data[src + 3];
        b += grid.data[src + 4];
      }
      const inv = 1 / grid.na;
      const dst = (iy * grid.nr + ir) * 4;
      bytes[dst] = Math.round(clamp01(r * inv) * 255);
      bytes[dst + 1] = Math.round(clamp01(g * inv) * 255);
      bytes[dst + 2] = Math.round(clamp01(b * inv) * 255);
      bytes[dst + 3] = Math.round(clamp01(sv * inv) * 255);
    }
  }
  const tex = new THREE.DataTexture(bytes, grid.nr, grid.ny, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFallbackTexture(isSanctuary: boolean): THREE.DataTexture {
  const bytes = new Uint8Array(4 * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const i = (y * 4 + x) * 4;
      const u = x / 3;
      const v = y / 3;
      const sv = isSanctuary
        ? clamp01(0.45 + (1 - u) * 0.45 * (0.5 + 0.5 * v))
        : clamp01(0.88 - u * 0.56 + v * 0.14);
      bytes[i] = Math.round((isSanctuary ? 0.62 : 0.48) * sv * 255);
      bytes[i + 1] = Math.round((isSanctuary ? 0.56 : 0.44) * sv * 255);
      bytes[i + 2] = Math.round((isSanctuary ? 0.48 : 0.40) * sv * 255);
      bytes[i + 3] = Math.round(sv * 255);
    }
  }
  const tex = new THREE.DataTexture(bytes, 4, 4, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ensureTexturesInitialized(): void {
  if (!corridorTex) {
    corridorTex = cachedData
      ? packCorridorDataTexture(cachedData.corridor)
      : makeFallbackTexture(false);
    sharedUniforms.uGICorridorTex.value = corridorTex;
  }
  if (!sanctuaryTex) {
    sanctuaryTex = cachedData
      ? packSanctuaryDataTexture(cachedData.sanctuary)
      : makeFallbackTexture(true);
    sharedUniforms.uGISanctuaryTex.value = sanctuaryTex;
  }
}

/**
 * Loads `/baked/gi_probes.json` once (idempotent). Safe to call on mount or eagerly.
 */
export function loadGIProbes(url = '/baked/gi_probes.json'): Promise<GIProbeData | null> {
  ensureTexturesInitialized();
  if (cachedData) return Promise.resolve(cachedData);
  if (loadPromise) return loadPromise;

  loadPromise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<GIProbeData>;
    })
    .then((json) => {
      cachedData = json;
      GI_PROBE_STATUS.loaded = true;
      GI_PROBE_STATUS.corridorProbes = json.corridor.nr * json.corridor.ny;
      GI_PROBE_STATUS.sanctuaryProbes =
        json.sanctuary.nr * json.sanctuary.ny * json.sanctuary.na;

      // Update live textures in-place so existing injected materials refresh smoothly
      const nextCorr = packCorridorDataTexture(json.corridor);
      const nextSanc = packSanctuaryDataTexture(json.sanctuary);
      if (corridorTex && corridorTex !== sharedUniforms.uGICorridorTex.value) {
        corridorTex.dispose();
      }
      if (sanctuaryTex && sanctuaryTex !== sharedUniforms.uGISanctuaryTex.value) {
        sanctuaryTex.dispose();
      }
      corridorTex = nextCorr;
      sanctuaryTex = nextSanc;
      sharedUniforms.uGICorridorTex.value = nextCorr;
      sharedUniforms.uGISanctuaryTex.value = nextSanc;
      sharedUniforms.uGILoaded.value = 1.0;
      return json;
    })
    .catch((err) => {
      console.warn('[giProbes] Falling back to analytical GI field:', err);
      loadPromise = null;
      return null;
    });

  return loadPromise;
}

/** Returns the live shared GPU DataTexture (analytical fallback until JSON finishes loading). */
export function getGIProbeTexture(kind: 'corridor' | 'sanctuary'): THREE.DataTexture {
  ensureTexturesInitialized();
  return kind === 'corridor' ? corridorTex! : sanctuaryTex!;
}

/** Returns live shared shader uniforms (`uGICorridorTex`, `uGISanctuaryTex`, `uGILoaded`). */
export function getGIProbeUniforms() {
  ensureTexturesInitialized();
  return sharedUniforms;
}

/**
 * Samples baked 2-bounce GI & sky visibility in the helical bookcase/stair cross-section.
 * @param radialDist World radius from central helix axis (STAIR_R = 4.8m; bookcase = 6.55m)
 * @param heightAboveTread Local vertical offset above the helical centerline (tread top = 0.14m)
 */
export function sampleCorridorGI(
  radialDist: number,
  heightAboveTread: number,
  out: SampledGI = { ...DEFAULT_SAMPLE }
): SampledGI {
  if (!cachedData) {
    const cubbyDepth = clamp01((radialDist - 5.6) / 1.15);
    const skyVis = clamp01(0.9 - cubbyDepth * 0.62 + clamp01(heightAboveTread / 1.5) * 0.12);
    out.skyVis = skyVis;
    out.sunVis = clamp01(1.0 - cubbyDepth * 0.92);
    out.giR = 0.24 + skyVis * 0.36;
    out.giG = 0.20 + skyVis * 0.32;
    out.giB = 0.14 + skyVis * 0.34;
    return out;
  }

  const g = cachedData.corridor;
  const u = clamp01((radialDist - g.rMin) / (g.rMax - g.rMin)) * (g.nr - 1);
  const v = clamp01((heightAboveTread - g.yMin) / (g.yMax - g.yMin)) * (g.ny - 1);
  const x0 = Math.floor(u);
  const y0 = Math.floor(v);
  const x1 = Math.min(g.nr - 1, x0 + 1);
  const y1 = Math.min(g.ny - 1, y0 + 1);
  const fx = u - x0;
  const fy = v - y0;

  const read = (ix: number, iy: number, c: number) => g.data[(iy * g.nr + ix) * 5 + c];
  const bilerp = (c: number) =>
    (read(x0, y0, c) * (1 - fx) + read(x1, y0, c) * fx) * (1 - fy) +
    (read(x0, y1, c) * (1 - fx) + read(x1, y1, c) * fx) * fy;

  out.skyVis = bilerp(0);
  out.sunVis = bilerp(1);
  out.giR = bilerp(2);
  out.giG = bilerp(3);
  out.giB = bilerp(4);
  return out;
}

/**
 * Samples baked 2-bounce GI & sky visibility inside the 20F Borges Sanctuary rotunda.
 * Coordinates are local to Floor20BorgesSanctuary (floor top = 0.42m, outer wall = 9.86m).
 */
export function sampleSanctuaryGI(
  x: number,
  localY: number,
  z: number,
  out: SampledGI = { ...DEFAULT_SAMPLE }
): SampledGI {
  const r = Math.hypot(x, z);
  if (!cachedData) {
    const oculusFactor = Math.exp(-Math.pow(r / 3.8, 2));
    const plinthDip = Math.exp(-Math.pow((r - 5.8) / 0.85, 2)) * Math.exp(-Math.max(0, localY - 0.42) * 1.4) * 0.25;
    out.skyVis = clamp01(0.32 + oculusFactor * 0.56 - plinthDip);
    out.sunVis = clamp01(oculusFactor * 0.85);
    out.giR = 0.36 + out.skyVis * 0.44;
    out.giG = 0.31 + out.skyVis * 0.40;
    out.giB = 0.25 + out.skyVis * 0.34;
    return out;
  }

  const g = cachedData.sanctuary;
  const twoPi = Math.PI * 2;
  const ang = ((Math.atan2(z, x) % twoPi) + twoPi) % twoPi;
  const uA = (ang / twoPi) * g.na;
  const ia0 = Math.floor(uA) % g.na;
  const ia1 = (ia0 + 1) % g.na;
  const fa = uA - Math.floor(uA);

  const uR = clamp01((r - g.rMin) / (g.rMax - g.rMin)) * (g.nr - 1);
  const ir0 = Math.floor(uR);
  const ir1 = Math.min(g.nr - 1, ir0 + 1);
  const fr = uR - ir0;

  const uY = clamp01((localY - g.yMin) / (g.yMax - g.yMin)) * (g.ny - 1);
  const iy0 = Math.floor(uY);
  const iy1 = Math.min(g.ny - 1, iy0 + 1);
  const fy = uY - iy0;

  const read = (ia: number, iy: number, ir: number, c: number) =>
    g.data[((ia * g.ny + iy) * g.nr + ir) * 5 + c];
  const trilerp = (c: number) => {
    const c00 = read(ia0, iy0, ir0, c) * (1 - fr) + read(ia0, iy0, ir1, c) * fr;
    const c01 = read(ia0, iy1, ir0, c) * (1 - fr) + read(ia0, iy1, ir1, c) * fr;
    const c10 = read(ia1, iy0, ir0, c) * (1 - fr) + read(ia1, iy0, ir1, c) * fr;
    const c11 = read(ia1, iy1, ir0, c) * (1 - fr) + read(ia1, iy1, ir1, c) * fr;
    return (c00 * (1 - fy) + c01 * fy) * (1 - fa) + (c10 * (1 - fy) + c11 * fy) * fa;
  };

  out.skyVis = trilerp(0);
  out.sunVis = trilerp(1);
  out.giR = trilerp(2);
  out.giG = trilerp(3);
  out.giB = trilerp(4);
  return out;
}

/** Returns baked sky-visibility AO multiplier for a 20F dome coffer tier (0..3) & recess depth (0..1). */
export function sampleSanctuaryCofferAO(tierIndex: number, recessDepth01: number): number {
  const t = clamp01(recessDepth01);
  if (!cachedData) {
    const tierFrac = clamp01(tierIndex / 3);
    const rim = 0.56 + tierFrac * 0.28;
    const recess = 0.14 + tierFrac * 0.16;
    return rim * (1 - t) + recess * t;
  }
  const tiers = cachedData.sanctuary.cofferOcclusion;
  const idx = Math.max(0, Math.min(tiers.length - 1, Math.round(tierIndex)));
  const info = tiers[idx];
  if (t < 0.5) {
    const k = t * 2;
    return info.rimSkyVis * (1 - k) + info.midSkyVis * k;
  }
  const k = (t - 0.5) * 2;
  return info.midSkyVis * (1 - k) + info.recessSkyVis * k;
}

/**
 * Safely injects baked corridor cubby/stair 2-bounce GI & sky-visibility occlusion
 * into a MeshStandardMaterial / MeshPhysicalMaterial via `onBeforeCompile`.
 * Modulates indirect diffuse brightness only — zero extra lights, zero shadow cost.
 */
export function injectCorridorGIShader(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: GIShaderOptions = {}
): void {
  ensureTexturesInitialized();
  const aoStrength = options.aoStrength ?? 0.42;
  const giStrength = options.giStrength ?? 0.24;
  const prevCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey?.bind(material);

  material.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey() : ''}_babelCorrGI_${options.cacheKey ?? 'v1'}`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uGICorridorTex = sharedUniforms.uGICorridorTex;
    shader.uniforms.uGIAOStrength = { value: aoStrength };
    shader.uniforms.uGIBounceStrength = { value: giStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vGIWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 giWp = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           giWp = instanceMatrix * giWp;
         #endif
         giWp = modelMatrix * giWp;
         vGIWorldPos = giWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uGICorridorTex;
         uniform float uGIAOStrength;
         uniform float uGIBounceStrength;
         varying vec3 vGIWorldPos;`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         float giRad = length(vGIWorldPos.xz);
         float giT = fract(atan(vGIWorldPos.z, vGIWorldPos.x) / 6.283185307);
         float giLocalY = mod(vGIWorldPos.y - giT * 10.5 + 11.0, 10.5) - 0.5;
         float giU = clamp((giRad - 3.8) / 3.15, 0.0, 1.0);
         float giV = clamp((giLocalY + 0.15) / 2.20, 0.0, 1.0);
         vec4 giSample = texture2D(uGICorridorTex, vec2(giU, giV));
         float giOcc = mix(1.0, clamp(giSample.a * 1.12, 0.28, 1.0), uGIAOStrength);
         reflectedLight.indirectDiffuse *= giOcc;
         reflectedLight.indirectDiffuse += diffuseColor.rgb * giSample.rgb * uGIBounceStrength;`
      );
  };
  material.needsUpdate = true;
}

/**
 * Safely injects baked 20F Borges Sanctuary rotunda sky-visibility, plinth base occlusion,
 * and warm oculus/window 2-bounce diffuse GI into a MeshStandardMaterial / MeshPhysicalMaterial.
 */
export function injectSanctuaryGIShader(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: GIShaderOptions = {}
): void {
  ensureTexturesInitialized();
  const aoStrength = options.aoStrength ?? 0.52;
  const giStrength = options.giStrength ?? 0.22;
  const floorBaseY = options.floorBaseY ?? 19 * 10.5;
  const prevCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey?.bind(material);

  material.customProgramCacheKey = () =>
    `${prevCacheKey ? prevCacheKey() : ''}_babelSancGI_${options.cacheKey ?? 'v1'}`;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uGISanctuaryTex = sharedUniforms.uGISanctuaryTex;
    shader.uniforms.uGIAOStrength = { value: aoStrength };
    shader.uniforms.uGIBounceStrength = { value: giStrength };
    shader.uniforms.uGIFloorBaseY = { value: floorBaseY };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vGISancWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 giSwp = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           giSwp = instanceMatrix * giSwp;
         #endif
         giSwp = modelMatrix * giSwp;
         vGISancWorldPos = giSwp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform sampler2D uGISanctuaryTex;
         uniform float uGIAOStrength;
         uniform float uGIBounceStrength;
         uniform float uGIFloorBaseY;
         varying vec3 vGISancWorldPos;`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         float giSR = length(vGISancWorldPos.xz);
         float giSY = vGISancWorldPos.y - uGIFloorBaseY;
         float giSU = clamp((giSR - 0.2) / 9.4, 0.0, 1.0);
         float giSV = clamp((giSY - 0.46) / 8.59, 0.0, 1.0);
         vec4 giSS = texture2D(uGISanctuaryTex, vec2(giSU, giSV));
         float giSOcc = mix(1.0, clamp(giSS.a * 1.18, 0.26, 1.0), uGIAOStrength);
         reflectedLight.indirectDiffuse *= giSOcc;
         reflectedLight.indirectDiffuse += diffuseColor.rgb * giSS.rgb * uGIBounceStrength;`
      );
  };
  material.needsUpdate = true;
}
