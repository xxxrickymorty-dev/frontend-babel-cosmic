import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  sampleSculptedTerrainHeight,
  type SculptedTerrainOptions,
} from './TerrainWater';

/**
 * Reusable GAFA-inspired realistic botanical builder (`landFlora.js` + `landTrees.js`):
 * - Tapered curved multi-branch trunks with continuous cylindrical UVs (`u = circumference, v = length`)
 *   so real Poly Haven bark PBR (`albedo`, `normal`, `roughness`) wraps cleanly with zero stretching.
 * - Subtly cupped multi-segment foliage card geometry (never flat paper billboards).
 * - Deterministic minimum canopy spacing & `sampleSculptedTerrainHeight` grounding.
 * - Designed for `alphaToCoverage: true`, `alphaTest: 0.25`, `depthWrite: true`, `DoubleSide`.
 */

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a tapered organic tube along a 3D Catmull-Rom spline with continuous cylindrical UVs
 * (`u` wraps around circumference, `v` scales proportionally to arc length for crisp bark PBR).
 */
export function buildTaperedBranchGeo(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 12,
  radialSegments = 8,
  uvRepeatU = 1.0,
  uvRepeatVPerMeter = 3.2
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const length = curve.getLength();
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const vertsPerRing = radialSegments + 1;
  const vertCount = (tubularSegments + 1) * vertsPerRing;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const vDir = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    // Natural nonlinear taper with slight root flare near base
    const flare = t < 0.16 ? Math.pow(1.0 - t / 0.16, 2.0) * 0.24 : 0.0;
    const rad = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85)) * (1.0 + flare);

    const N = frames.normals[i];
    const B = frames.binormals[i];
    const vCoord = t * length * uvRepeatVPerMeter;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      // Subtle bark ridge irregularity on larger lower trunks
      const ridge =
        radiusStart > 0.035 ? 1.0 + Math.sin(theta * 5.0 + t * 8.0) * 0.045 * (1.0 - t * 0.5) : 1.0;

      vDir.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize();

      const idx = i * vertsPerRing + j;
      positions[idx * 3] = P.x + vDir.x * rad * ridge;
      positions[idx * 3 + 1] = P.y + vDir.y * rad * ridge;
      positions[idx * 3 + 2] = P.z + vDir.z * rad * ridge;

      normals[idx * 3] = vDir.x;
      normals[idx * 3 + 1] = vDir.y;
      normals[idx * 3 + 2] = vDir.z;

      uvs[idx * 2] = u * uvRepeatU;
      uvs[idx * 2 + 1] = vCoord;
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function mergeBranchParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    for (const key of Object.keys(out.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        out.deleteAttribute(key);
      }
    }
    g.dispose();
    return out;
  });
  const merged = mergeGeometries(nonIndexed, false);
  for (const g of nonIndexed) g.dispose();
  if (!merged) {
    throw new Error('RealisticFoliage: failed to merge branch geometries.');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Normalized weeping willow trunk (`height ≈ 1.0`, grounded at `y = 0`):
 * gnarled leaning trunk, flared root buttresses, 5 arching primary boughs, 10 fine tertiary limbs.
 */
export function buildRealisticWillowTrunkGeo(seed = 17): THREE.BufferGeometry {
  const r = seededRng(seed);
  const parts: THREE.BufferGeometry[] = [];

  // Primary leaning gnarled trunk
  parts.push(
    buildTaperedBranchGeo(
      [
        new THREE.Vector3(0.0, -0.02, 0.0),
        new THREE.Vector3(0.028, 0.16, -0.018),
        new THREE.Vector3(-0.024, 0.36, 0.022),
        new THREE.Vector3(0.006, 0.54, -0.008),
      ],
      0.068,
      0.036,
      14,
      9,
      1.0,
      4.5
    )
  );

  // 5 flared root buttresses anchoring cleanly into mossy bank
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (r() - 0.5) * 0.35;
    const reach = 0.13 + r() * 0.05;
    parts.push(
      buildTaperedBranchGeo(
        [
          new THREE.Vector3(Math.cos(a) * 0.022, 0.14 + r() * 0.04, Math.sin(a) * 0.022),
          new THREE.Vector3(Math.cos(a) * reach * 0.65, 0.045, Math.sin(a) * reach * 0.65),
          new THREE.Vector3(Math.cos(a) * reach, -0.03, Math.sin(a) * reach),
        ],
        0.028,
        0.008,
        6,
        6,
        0.8,
        4.0
      )
    );
  }

  // 5 sweeping arching primary boughs + 2 fine tertiary drooping twigs each
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + (r() - 0.5) * 0.25;
    const reach = 0.24 + r() * 0.09;
    const peak = 0.78 + r() * 0.10;
    const mid = new THREE.Vector3(Math.cos(a) * reach * 0.45, 0.69 + r() * 0.05, Math.sin(a) * reach * 0.45);
    const tip = new THREE.Vector3(Math.cos(a) * reach, peak, Math.sin(a) * reach);
    parts.push(
      buildTaperedBranchGeo(
        [new THREE.Vector3(0.0, 0.48 + r() * 0.05, 0.0), mid, tip],
        0.028,
        0.011,
        10,
        7,
        0.8,
        4.5
      )
    );

    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const sa = a + side * (0.42 + r() * 0.35);
      const sReach = reach * (0.85 + r() * 0.35);
      parts.push(
        buildTaperedBranchGeo(
          [
            mid.clone(),
            new THREE.Vector3(Math.cos(sa) * sReach * 0.72, peak - 0.03 + r() * 0.04, Math.sin(sa) * sReach * 0.72),
            new THREE.Vector3(Math.cos(sa) * sReach, peak - 0.14 - r() * 0.06, Math.sin(sa) * sReach),
          ],
          0.014,
          0.004,
          7,
          5,
          0.6,
          5.0
        )
      );
    }
  }

  return mergeBranchParts(parts);
}

/**
 * Windswept gnarled Edo pine or cherry blossom trunk (`height ≈ 1.0`, grounded at `y = 0`)
 * with asymmetric cantilevered boughs designed for layered `alphaToCoverage` cloud-pad or sakura sprays.
 */
export function buildRealisticSakuraPineTrunkGeo(
  variant: 'pine' | 'sakura',
  seed = 51
): THREE.BufferGeometry {
  const r = seededRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const isPine = variant === 'pine';

  const leanX = isPine ? 0.18 : 0.09;
  const leanZ = isPine ? -0.04 : 0.03;

  // Windswept sinuous main trunk
  parts.push(
    buildTaperedBranchGeo(
      [
        new THREE.Vector3(0.0, -0.03, 0.0),
        new THREE.Vector3(leanX * 0.35, 0.22, leanZ * 0.4),
        new THREE.Vector3(leanX * 0.85, 0.46, -leanZ * 0.6),
        new THREE.Vector3(leanX * 0.62, 0.72, leanZ * 0.5),
        new THREE.Vector3(leanX * 0.96, isPine ? 0.88 : 0.84, leanZ * 0.2),
      ],
      isPine ? 0.066 : 0.056,
      0.016,
      16,
      9,
      1.0,
      4.5
    )
  );

  // Flared anchor roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.45 + (r() - 0.5) * 0.3;
    const rr = 0.14 + r() * 0.05;
    parts.push(
      buildTaperedBranchGeo(
        [
          new THREE.Vector3(0, 0.11, 0),
          new THREE.Vector3(Math.cos(a) * rr * 0.55, 0.035, Math.sin(a) * rr * 0.55),
          new THREE.Vector3(Math.cos(a) * rr, -0.03, Math.sin(a) * rr),
        ],
        0.026,
        0.008,
        6,
        6
      )
    );
  }

  // Asymmetric cantilevered boughs
  const boughs = isPine
    ? [
        { p0: [leanX * 0.78, 0.48, -leanZ * 0.3], p1: [0.36, 0.52, 0.04], p2: [0.56, 0.50, 0.08], r0: 0.026 },
        { p0: [leanX * 0.70, 0.62, leanZ * 0.2], p1: [-0.14, 0.66, -0.08], p2: [-0.36, 0.64, -0.14], r0: 0.022 },
        { p0: [leanX * 0.72, 0.72, leanZ * 0.4], p1: [0.24, 0.79, -0.14], p2: [0.42, 0.80, -0.22], r0: 0.018 },
        { p0: [leanX * 0.90, 0.82, leanZ * 0.2], p1: [0.12, 0.92, 0.10], p2: [0.26, 0.95, 0.14], r0: 0.014 },
      ]
    : [
        { p0: [leanX * 0.62, 0.44, 0.0], p1: [0.26, 0.58, 0.08], p2: [0.44, 0.64, 0.14], r0: 0.024 },
        { p0: [leanX * 0.56, 0.52, 0.0], p1: [-0.18, 0.64, 0.12], p2: [-0.36, 0.70, 0.18], r0: 0.022 },
        { p0: [leanX * 0.68, 0.60, leanZ * 0.3], p1: [0.06, 0.74, -0.20], p2: [0.12, 0.80, -0.34], r0: 0.020 },
        { p0: [leanX * 0.74, 0.68, leanZ * 0.3], p1: [0.22, 0.82, -0.04], p2: [0.34, 0.88, -0.08], r0: 0.016 },
        { p0: [leanX * 0.86, 0.76, leanZ * 0.2], p1: [-0.12, 0.86, -0.04], p2: [-0.22, 0.92, -0.08], r0: 0.014 },
      ];

  for (const b of boughs) {
    parts.push(
      buildTaperedBranchGeo(
        [
          new THREE.Vector3(b.p0[0], b.p0[1], b.p0[2]),
          new THREE.Vector3(b.p1[0], b.p1[1], b.p1[2]),
          new THREE.Vector3(b.p2[0], b.p2[1], b.p2[2]),
        ],
        b.r0,
        0.005,
        8,
        6
      )
    );
  }

  return mergeBranchParts(parts);
}

/**
 * Tall alpine boreal spruce trunk (`height ≈ 1.0`, grounded at `y = 0`) with
 * straight slightly-curved bole and subtle drooping radial stub branches hidden under snow-spruce boughs.
 */
export function buildRealisticSpruceTrunkGeo(seed = 101): THREE.BufferGeometry {
  const r = seededRng(seed);
  const parts: THREE.BufferGeometry[] = [];

  parts.push(
    buildTaperedBranchGeo(
      [
        new THREE.Vector3(0.0, -0.03, 0.0),
        new THREE.Vector3((r() - 0.5) * 0.014, 0.30, (r() - 0.5) * 0.014),
        new THREE.Vector3((r() - 0.5) * 0.018, 0.66, (r() - 0.5) * 0.018),
        new THREE.Vector3(0.0, 0.98, 0.0),
      ],
      0.042,
      0.006,
      12,
      7,
      1.0,
      5.2
    )
  );

  // Subtle internal radial branch whorls supporting snow-spruce tiers
  const tiers = [0.22, 0.36, 0.50, 0.64, 0.78];
  tiers.forEach((ty, ti) => {
    const reach = (1.0 - ty) * 0.24;
    const count = ti < 3 ? 4 : 3;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ti * 0.85;
      parts.push(
        buildTaperedBranchGeo(
          [
            new THREE.Vector3(0, ty, 0),
            new THREE.Vector3(Math.cos(a) * reach * 0.6, ty - 0.025, Math.sin(a) * reach * 0.6),
            new THREE.Vector3(Math.cos(a) * reach, ty - 0.055, Math.sin(a) * reach),
          ],
          0.011 * (1.0 - ty * 0.45),
          0.003,
          4,
          4
        )
      );
    }
  });

  return mergeBranchParts(parts);
}

/**
 * Subtly double-curved foliage card geometry so `alphaToCoverage` leaves never read as flat paper planes.
 */
export function buildCurvedFoliageCardGeo(
  width: number,
  height: number,
  archZ = 0.18,
  droopY = 0.14,
  segX = 3,
  segY = 4,
  pivotTop = false
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfW = Math.max(width * 0.5, 1e-4);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / halfW; // -1..1
    const normTop = 0.5 - y / Math.max(height, 1e-4); // 0 at top -> 1 at bottom
    const zCurve = -(nx * nx) * archZ + normTop * normTop * droopY;
    pos.setZ(i, zCurve);
    if (pivotTop) {
      pos.setY(i, y - height * 0.5);
    }
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Standard GAFA-compliant foliage material using `alphaToCoverage: true` + `depthWrite: true`
 * for crisp feathery silhouettes with zero sorting artifacts under SMAA.
 */
export function createBotanicalCardMaterial(
  map: THREE.Texture,
  options: {
    alphaTest?: number;
    roughness?: number;
    color?: string;
    emissive?: string;
    emissiveIntensity?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map,
    color: options.color ?? '#FFFFFF',
    alphaTest: options.alphaTest ?? 0.25,
    alphaToCoverage: true,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    roughness: options.roughness ?? 0.88,
    metalness: 0.0,
  });
  if (options.emissive) {
    mat.emissive.set(options.emissive);
    mat.emissiveIntensity = options.emissiveIntensity ?? 0.08;
  }
  return mat;
}

export interface TreeSpec {
  x: number;
  y: number;
  z: number;
  height: number;
  rotY: number;
  scaleXZ?: number;
}

/**
 * Generates multi-ring hanging willow curtain matrices + subtle Monet sage/chartreuse instance colors.
 */
export function generateWeepingWillowCanopyMatrices(
  trees: TreeSpec[],
  seed = 707
): { matrices: THREE.Matrix4[]; colors: THREE.Color[] } {
  const r = seededRng(seed);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();

  const palette = [
    new THREE.Color('#EEF5DA'), // sunlit warm chartreuse drape
    new THREE.Color('#DCEACA'), // fresh Giverny spring sage
    new THREE.Color('#C1D8BC'), // cool mid olive-sage
    new THREE.Color('#97B59E'), // inner cool blue-green shadow
  ];

  trees.forEach((tr) => {
    // Organic domed weeping willow crown: tall arched center core, rounded shoulder tier, gently drooping outer veil
    const layers = [
      { count: 6, ringR: 0.14, yFrac: 0.80, scaleW: 0.78, scaleH: 0.90, tilt: 0.24, colBase: 3 },
      { count: 7, ringR: 0.26, yFrac: 0.72, scaleW: 0.92, scaleH: 0.98, tilt: 0.34, colBase: 2 },
      { count: 7, ringR: 0.36, yFrac: 0.62, scaleW: 0.96, scaleH: 0.96, tilt: 0.28, colBase: 0 },
    ];
    for (const ly of layers) {
      for (let i = 0; i < ly.count; i++) {
        const ang = (i / ly.count) * Math.PI * 2 + tr.rotY + (r() - 0.5) * 0.45;
        const rad = tr.height * ly.ringR * (tr.scaleXZ ?? 1.0) * (0.82 + r() * 0.34);
        const cy = tr.y + tr.height * (ly.yFrac + (r() - 0.5) * 0.12);
        dummy.position.set(tr.x + Math.cos(ang) * rad, cy, tr.z + Math.sin(ang) * rad);
        dummy.rotation.set(
          ly.tilt + (r() - 0.5) * 0.18,
          -ang + Math.PI * 0.5 + (r() - 0.5) * 0.42,
          (r() - 0.5) * 0.20
        );
        const sc = (tr.height / 5.8) * (0.86 + r() * 0.24);
        dummy.scale.set(sc * ly.scaleW, sc * ly.scaleH, 1.0);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());

        const ci = ly.colBase === 3 ? 3 : Math.floor(r() * 3);
        colors.push(palette[ci].clone().offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.05));
      }
    }
  });

  return { matrices, colors };
}

/**
 * Generates tiered conical snow-laden boreal spruce bough whorls (`matrices` + subtle blue-white tint variance).
 * Designed for `buildCurvedFoliageCardGeo(..., pivotTop = true)` with `snow_spruce_bough.webp`.
 */
export function generateAlpineSpruceBoughMatrices(
  trees: TreeSpec[],
  seed = 1010
): { matrices: THREE.Matrix4[]; colors: THREE.Color[] } {
  const r = seededRng(seed);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();

  const palette = [
    new THREE.Color('#F4F8FF'),
    new THREE.Color('#E3ECF7'),
    new THREE.Color('#CBD9EB'),
    new THREE.Color('#B4C8DF'),
  ];

  // 7 tapering whorls from bottom skirt to crisp narrow crown tip (zero low-poly cones!)
  const whorls = [
    { yFrac: 0.26, count: 5, pitch: 1.18, lenFrac: 0.36, wFrac: 0.34 },
    { yFrac: 0.39, count: 5, pitch: 1.12, lenFrac: 0.32, wFrac: 0.30 },
    { yFrac: 0.52, count: 5, pitch: 1.06, lenFrac: 0.27, wFrac: 0.26 },
    { yFrac: 0.65, count: 4, pitch: 0.98, lenFrac: 0.22, wFrac: 0.21 },
    { yFrac: 0.77, count: 4, pitch: 0.90, lenFrac: 0.17, wFrac: 0.16 },
    { yFrac: 0.88, count: 3, pitch: 0.78, lenFrac: 0.12, wFrac: 0.12 },
    { yFrac: 0.97, count: 3, pitch: 0.52, lenFrac: 0.09, wFrac: 0.09 },
  ];

  trees.forEach((tr) => {
    const xz = tr.scaleXZ ?? 1.0;
    whorls.forEach((wh, wi) => {
      for (let k = 0; k < wh.count; k++) {
        const ang = (k / wh.count) * Math.PI * 2 + tr.rotY + wi * 0.72 + (r() - 0.5) * 0.25;
        const inset = tr.height * 0.015;
        dummy.position.set(
          tr.x + Math.cos(ang) * inset,
          tr.y + tr.height * (wh.yFrac + (r() - 0.5) * 0.025),
          tr.z + Math.sin(ang) * inset
        );
        // Orient card pivoted at top (trunk attachment) sweeping outward & gently downward
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(
          -wh.pitch + (r() - 0.5) * 0.10,
          -ang + Math.PI * 0.5,
          (r() - 0.5) * 0.10
        );
        dummy.scale.set(
          tr.height * wh.wFrac * xz * (0.92 + r() * 0.16),
          tr.height * wh.lenFrac * (0.92 + r() * 0.18),
          1.0
        );
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
        // Lower whorls subtly cooler/darker for authentic ambient self-shadowing
        const ci = wi <= 1 ? 3 : wi <= 3 ? 2 : Math.floor(r() * 2);
        colors.push(palette[ci].clone());
      }
    });
  });

  return { matrices, colors };
}

/**
 * Generates deterministic reed/iris clump transforms hugging a circular shoreline radius
 * using `sampleSculptedTerrainHeight` when provided.
 */
export function generateShorelineReedMatrices(options: {
  angles: number[];
  baseRadius: number;
  baseY: number;
  terrainOpts?: SculptedTerrainOptions;
  cardsPerClump?: number;
  scaleRange?: [number, number];
  seed?: number;
}): { matrices: THREE.Matrix4[]; colors: THREE.Color[] } {
  const {
    angles,
    baseRadius,
    baseY,
    terrainOpts,
    cardsPerClump = 3,
    scaleRange = [1.05, 1.85],
    seed = 777,
  } = options;
  const r = seededRng(seed);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color('#DCE6BE'),
    new THREE.Color('#BACF9E'),
    new THREE.Color('#97B584'),
  ];

  for (const a of angles) {
    const rad = baseRadius + (r() - 0.5) * 1.15;
    const cx = Math.cos(a) * rad;
    const cz = Math.sin(a) * rad;
    const cy = terrainOpts ? sampleSculptedTerrainHeight(terrainOpts, cx, cz) - 0.08 : baseY;
    const h = THREE.MathUtils.lerp(scaleRange[0], scaleRange[1], r());

    for (let k = 0; k < cardsPerClump; k++) {
      dummy.position.set(cx + (r() - 0.5) * 0.25, cy, cz + (r() - 0.5) * 0.25);
      dummy.rotation.set((r() - 0.5) * 0.14, (k / cardsPerClump) * Math.PI + r() * 0.5, (r() - 0.5) * 0.10);
      dummy.scale.set(h * (0.85 + r() * 0.3), h, 1.0);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
      colors.push(palette[Math.floor(r() * palette.length)].clone());
    }
  }

  return { matrices, colors };
}

/**
 * Deterministic minimum-spacing scatter helper (GAFA `landTrees.js` spatial hash pattern)
 * grounded directly onto `sampleSculptedTerrainHeight`.
 */
export function scatterGroundedTrees(options: {
  count: number;
  minRadius: number;
  maxRadius: number;
  minSpacing: number;
  heightRange: [number, number];
  terrainOpts: SculptedTerrainOptions;
  seed?: number;
  exclude?: (x: number, z: number, angle: number, radius: number) => boolean;
  sinkY?: number;
}): TreeSpec[] {
  const {
    count,
    minRadius,
    maxRadius,
    minSpacing,
    heightRange,
    terrainOpts,
    seed = 19286,
    exclude,
    sinkY = 0.08,
  } = options;
  const r = seededRng(seed);
  const placed: TreeSpec[] = [];
  const minDistSq = minSpacing * minSpacing;
  const maxAttempts = count * 18;

  for (let attempt = 0; attempt < maxAttempts && placed.length < count; attempt++) {
    const angle = r() * Math.PI * 2;
    const rad = Math.sqrt(THREE.MathUtils.lerp(minRadius * minRadius, maxRadius * maxRadius, r()));
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (exclude && exclude(x, z, angle, rad)) continue;

    let tooClose = false;
    for (let i = 0; i < placed.length; i++) {
      const dx = x - placed[i].x;
      const dz = z - placed[i].z;
      if (dx * dx + dz * dz < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const y = sampleSculptedTerrainHeight(terrainOpts, x, z) - sinkY;
    placed.push({
      x,
      y,
      z,
      height: THREE.MathUtils.lerp(heightRange[0], heightRange[1], r()),
      rotY: r() * Math.PI * 2,
      scaleXZ: 0.88 + r() * 0.24,
    });
  }

  return placed;
}
