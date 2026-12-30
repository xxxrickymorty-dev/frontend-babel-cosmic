/**
 * Offline Deterministic 2-Bounce Diffuse GI & Sky-Visibility Baker
 * Outputs: public/baked/gi_probes.json
 *
 * Pure Node.js (zero dependencies). Uses deterministic Fibonacci hemisphere sampling
 * and ray-marching against analytic SDF / boundary models of:
 *   1) Helical bookcase cubby & stair corridor cross-section (1F-19F)
 *   2) 20F Borges Sanctuary rotunda (windows, oculus shaft, recessed coffers, plinths)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'public', 'baked', 'gi_probes.json');

const PI = Math.PI;
const TWO_PI = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Deterministic cosine-weighted upper/full sphere directions
function makeSphereDirections(count) {
  const dirs = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const phi = i * GOLDEN_ANGLE;
    dirs.push([Math.cos(phi) * r, y, Math.sin(phi) * r]);
  }
  return dirs;
}

const DIRS_CORRIDOR = makeSphereDirections(96);
const DIRS_SANCTUARY = makeSphereDirections(112);

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const round3 = (v) => Math.round(v * 1000) / 1000;
const round4 = (v) => Math.round(v * 10000) / 10000;

function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function scale3(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

// ============================================================================
// 1. HELICAL BOOKCASE CUBBY / CORRIDOR CROSS-SECTION
// ============================================================================
// Local frame centered around STAIR_R = 4.8m:
//   r in [3.8, 7.0]  (outer edge -> stair tread [4.02..5.58] -> open gap -> bookcase [6.18..6.90])
//   y in [-0.2, 2.0] (relative to stair centerline; tread top is y = 0.14; bookcase top is y = 1.42)
//   z = tangent direction along helix (assumed extruded infinitely for cross-section)

const CORR_R_MIN = 3.8;
const CORR_R_MAX = 6.95;
const CORR_Y_MIN = -0.15;
const CORR_Y_MAX = 2.05;
const CORR_NR = 16;
const CORR_NY = 12;

const OAK_ALBEDO = [0.46, 0.29, 0.16];
const TRAV_ALBEDO = [0.82, 0.76, 0.65];
const BRASS_ALBEDO = [0.76, 0.61, 0.34];
const SKY_COOL = [0.68, 0.80, 0.96];
const SUN_WARM = [1.0, 0.86, 0.62];
const CORR_SUN_DIR = norm3([-0.68, 0.62, 0.38]); // Sunlight coming from open outer side

function sdBox2D(px, py, cx, cy, hx, hy) {
  const dx = Math.abs(px - cx) - hx;
  const dy = Math.abs(py - cy) - hy;
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0);
}

/**
 * Returns { dist, mat } where mat: 0=travertine tread, 1=oak bookcase, 2=brass rail
 */
function corridorSDF(r, y) {
  // Stair tread slab: r in [4.02, 5.58], y in [-0.08, 0.14]
  const dTread = sdBox2D(r, y, 4.80, 0.03, 0.78, 0.11);
  // Subtle riser shadow pocket behind/under outer edge
  const dBackWall = sdBox2D(r, y, 6.76, 0.71, 0.16, 0.71);
  // Bookcase plinth base: r in [6.16, 6.80], y in [0.0, 0.22]
  const dBase = sdBox2D(r, y, 6.48, 0.11, 0.32, 0.11);
  // Bookcase lower shelf plank: r in [6.20, 6.76], y in [0.56, 0.64]
  const dMidShelf = sdBox2D(r, y, 6.48, 0.60, 0.28, 0.04);
  // Bookcase top cornice overhang: r in [6.14, 6.84], y in [1.30, 1.44]
  const dTopShelf = sdBox2D(r, y, 6.49, 1.37, 0.35, 0.07);
  // Recessed books block on lower & upper shelves (slightly recessed inside cubby)
  const dBooksLo = sdBox2D(r, y, 6.52, 0.40, 0.12, 0.16);
  const dBooksHi = sdBox2D(r, y, 6.52, 0.96, 0.12, 0.22);
  // Next-floor helical soffit overhead at y=10.5 acts as partial zenith shield for inner radius
  const dUpperSoffit = sdBox2D(r, y, 5.40, 10.35, 2.20, 0.25);

  let best = dTread;
  let mat = 0;
  const test = (d, m) => {
    if (d < best) {
      best = d;
      mat = m;
    }
  };
  test(dBackWall, 1);
  test(dBase, 1);
  test(dMidShelf, 1);
  test(dTopShelf, 1);
  test(dBooksLo, 1);
  test(dBooksHi, 1);
  test(dUpperSoffit, 0);
  // Handrail curb accent
  const dRail = sdBox2D(r, y, 4.10, 0.92, 0.03, 0.03);
  test(dRail, 2);

  return { dist: best, mat };
}

function corridorAlbedo(mat) {
  if (mat === 0) return TRAV_ALBEDO;
  if (mat === 2) return BRASS_ALBEDO;
  return OAK_ALBEDO;
}

function traceCorridor(ox, oy, dir) {
  // Trace in (r, y) cross-section; tangential component advances slower in radial plane
  const dr = dir[0];
  const dy = dir[1];
  const stepLen = Math.hypot(dr, dy);
  let t = 0.045;
  const maxT = 14.0;
  for (let s = 0; s < 56; s++) {
    const px = ox + dr * t;
    const py = oy + dy * t;
    const hit = corridorSDF(px, py);
    if (hit.dist < 0.014) {
      return { hit: true, mat: hit.mat, px, py, t };
    }
    t += Math.max(0.035, hit.dist / Math.max(0.22, stepLen));
    if (t > maxT) break;
  }
  return { hit: false, mat: -1, px: ox + dr * maxT, py: oy + dy * maxT, t: maxT };
}

function bakeCorridor() {
  const count = CORR_NR * CORR_NY;
  const skyVis = new Float32Array(count);
  const sunVis = new Float32Array(count);
  const bounce0 = Array.from({ length: count }, () => [0, 0, 0]);

  const idxOf = (ir, iy) => iy * CORR_NR + ir;
  const posOf = (ir, iy) => [
    CORR_R_MIN + (ir / (CORR_NR - 1)) * (CORR_R_MAX - CORR_R_MIN),
    CORR_Y_MIN + (iy / (CORR_NY - 1)) * (CORR_Y_MAX - CORR_Y_MIN),
  ];

  // Pass 0: Sky visibility, sun visibility, and direct light irradiance
  for (let iy = 0; iy < CORR_NY; iy++) {
    for (let ir = 0; ir < CORR_NR; ir++) {
      const id = idxOf(ir, iy);
      let [r, y] = posOf(ir, iy);

      // Push sample to air side if inside solid wood/stone (e.g. deep book cubby interior)
      const init = corridorSDF(r, y);
      if (init.dist < 0.03) {
        const eps = 0.02;
        const gx = corridorSDF(r + eps, y).dist - corridorSDF(r - eps, y).dist;
        const gy = corridorSDF(r, y + eps).dist - corridorSDF(r, y - eps).dist;
        const n = norm3([gx, gy, 0]);
        const push = Math.min(0.42, 0.055 - init.dist);
        r += n[0] * push;
        y += n[1] * push;
      }

      let skyOpen = 0;
      let skyWeight = 0;
      for (let d = 0; d < DIRS_CORRIDOR.length; d++) {
        const dir = DIRS_CORRIDOR[d];
        if (dir[1] < -0.15) continue; // Measure sky visibility over open horizon-to-zenith hemisphere
        const w = 0.35 + Math.max(0, dir[1]) * 0.65;
        skyWeight += w;
        const res = traceCorridor(r, y, dir);
        if (!res.hit) {
          skyOpen += w;
        }
      }
      const sv = clamp01(skyOpen / Math.max(1e-4, skyWeight));
      skyVis[id] = sv;

      // Soft sun visibility along outer open sun ray + small jitter cone
      let sunHits = 0;
      const sunOffsets = [
        [0, 0, 0],
        [0.08, 0.06, 0],
        [-0.08, 0.05, 0],
        [0.05, -0.07, 0],
        [-0.05, -0.06, 0],
      ];
      for (const off of sunOffsets) {
        const sd = norm3(add3(CORR_SUN_DIR, off));
        const res = traceCorridor(r, y, sd);
        if (!res.hit) sunHits += 1;
      }
      const suv = sunHits / sunOffsets.length;
      sunVis[id] = suv;

      bounce0[id] = [
        SKY_COOL[0] * sv * 0.72 + SUN_WARM[0] * suv * 0.85,
        SKY_COOL[1] * sv * 0.72 + SUN_WARM[1] * suv * 0.85,
        SKY_COOL[2] * sv * 0.72 + SUN_WARM[2] * suv * 0.85,
      ];
    }
  }

  function sampleField(field, r, y) {
    const u = clamp01((r - CORR_R_MIN) / (CORR_R_MAX - CORR_R_MIN)) * (CORR_NR - 1);
    const v = clamp01((y - CORR_Y_MIN) / (CORR_Y_MAX - CORR_Y_MIN)) * (CORR_NY - 1);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(CORR_NR - 1, x0 + 1);
    const y1 = Math.min(CORR_NY - 1, y0 + 1);
    const fx = u - x0;
    const fy = v - y0;
    const c00 = field[idxOf(x0, y0)];
    const c10 = field[idxOf(x1, y0)];
    const c01 = field[idxOf(x0, y1)];
    const c11 = field[idxOf(x1, y1)];
    return [
      (c00[0] * (1 - fx) + c10[0] * fx) * (1 - fy) + (c01[0] * (1 - fx) + c11[0] * fx) * fy,
      (c00[1] * (1 - fx) + c10[1] * fx) * (1 - fy) + (c01[1] * (1 - fx) + c11[1] * fx) * fy,
      (c00[2] * (1 - fx) + c10[2] * fx) * (1 - fy) + (c01[2] * (1 - fx) + c11[2] * fx) * fy,
    ];
  }

  // Run 2 diffuse radiosity bounces
  const runBounce = (prevField, gain) => {
    const next = Array.from({ length: count }, () => [0, 0, 0]);
    for (let iy = 0; iy < CORR_NY; iy++) {
      for (let ir = 0; ir < CORR_NR; ir++) {
        const id = idxOf(ir, iy);
        const [r, y] = posOf(ir, iy);
        let acc = [0, 0, 0];
        let hits = 0;
        for (let d = 0; d < DIRS_CORRIDOR.length; d += 2) {
          const res = traceCorridor(r, y, DIRS_CORRIDOR[d]);
          if (res.hit) {
            const alb = corridorAlbedo(res.mat);
            const irr = sampleField(prevField, res.px, res.py);
            acc[0] += alb[0] * irr[0];
            acc[1] += alb[1] * irr[1];
            acc[2] += alb[2] * irr[2];
            hits += 1;
          }
        }
        const nSamples = Math.ceil(DIRS_CORRIDOR.length / 2);
        const scale = gain / Math.max(1, nSamples);
        next[id] = [
          acc[0] * scale,
          acc[1] * scale,
          acc[2] * scale,
        ];
        if (hits === 0) next[id] = [0, 0, 0];
      }
    }
    return next;
  };

  const bounce1 = runBounce(bounce0, 1.05);
  const bounce2 = runBounce(bounce1, 0.85);

  // Compact packed array: [skyVis, sunVis, giR, giG, giB]
  const data = [];
  for (let i = 0; i < count; i++) {
    const giR = bounce0[i][0] * 0.45 + bounce1[i][0] * 0.92 + bounce2[i][0] * 0.78;
    const giG = bounce0[i][1] * 0.45 + bounce1[i][1] * 0.92 + bounce2[i][1] * 0.78;
    const giB = bounce0[i][2] * 0.45 + bounce1[i][2] * 0.92 + bounce2[i][2] * 0.78;
    data.push(
      round3(skyVis[i]),
      round3(sunVis[i]),
      round3(clamp01(giR)),
      round3(clamp01(giG)),
      round3(clamp01(giB))
    );
  }

  return {
    rMin: CORR_R_MIN,
    rMax: CORR_R_MAX,
    yMin: CORR_Y_MIN,
    yMax: CORR_Y_MAX,
    nr: CORR_NR,
    ny: CORR_NY,
    stairRadius: 4.8,
    layout: 'flat_iy_ir_[skyVis,sunVis,giR,giG,giB]',
    data,
  };
}

// ============================================================================
// 2. 20F BORGES SANCTUARY ROTUNDA
// ============================================================================
// Matches Floor20BorgesSanctuary in Act5InfiniteBiomes.tsx:
//   Floor top y = 0.42, Rotunda outer wall r = 9.86..10.2
//   Dome ceiling rises from (r=9.86, y=5.8) to oculus (r=2.85, y=9.2)
//   16 arched windows centered at r=9.86, y=1.63..3.97
//   4 coffer tiers (r, y): (9.64,6.13), (9.02,7.05), (7.95,7.96), (5.36,8.78)
//   27 perimeter codex plinths at r=5.8, y=0.42..1.14
//   Central lectern dais r=2.25, y=0.42..0.64; pillar r=0.58, y=0.64..1.45

const SANC_R_MIN = 0.2;
const SANC_R_MAX = 9.6;
const SANC_Y_MIN = 0.46;
const SANC_Y_MAX = 9.05;
const SANC_NR = 10;
const SANC_NY = 9;
const SANC_NA = 8; // Azimuthal slices to capture window shaft bounce directionality

const TRAV_WALL_ALBEDO = [0.80, 0.72, 0.58];
const COFFER_PLASTER_ALBEDO = [0.76, 0.71, 0.63];
const OCULUS_SUN_DIR = norm3([2.65, 10.18, 1.2]); // From (2.4, 10.6, 1.2) -> (-0.25, 0.42, 0)
const OCULUS_WARM = [1.0, 0.87, 0.64];
const WINDOW_DAY = [0.90, 0.94, 0.99];
const COFFER_TIERS = [
  { r: 9.64, y: 6.13, depth: 0.34 },
  { r: 9.02, y: 7.05, depth: 0.36 },
  { r: 7.95, y: 7.96, depth: 0.36 },
  { r: 5.36, y: 8.78, depth: 0.30 },
];

function domeCeilingY(r) {
  // Smooth elliptical dome springing from (r=9.86, y=5.80) to oculus rim (r=2.85, y=9.22)
  if (r <= 2.85) return 9.8; // open oculus
  const t = clamp01((r - 2.85) / (9.86 - 2.85));
  return 9.22 - 3.42 * Math.pow(t, 1.65);
}

function isInWindowOpening(angle, y) {
  if (y < 1.63 || y > 3.97) return false;
  // 16 windows centered at ((i + 0.5) / 16) * 2*PI
  const slot = ((angle / TWO_PI) * 16 + 16) % 1;
  const distFromCenter = Math.abs(slot - 0.5);
  // Opening width 1.28m at r=9.86 -> arc fraction ~0.33 of each bay
  const halfFrac = y < 3.19 ? 0.175 : 0.175 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 3.19) / 0.78, 2)));
  return distFromCenter < halfFrac;
}

function traceSanctuary(ox, oy, oz, dir) {
  let t = 0.08;
  const maxT = 22.0;
  const step = 0.34;
  for (let s = 0; s < 64; s++) {
    const px = ox + dir[0] * t;
    const py = oy + dir[1] * t;
    const pz = oz + dir[2] * t;
    const r = Math.hypot(px, pz);

    // Floor plane
    if (py <= 0.42) {
      return { kind: 'wall', r: Math.min(r, 9.86), y: 0.46, angle: Math.atan2(pz, px), albedo: TRAV_WALL_ALBEDO, t };
    }
    // Central lectern dais & pillar
    if (r < 2.25 && py < 0.64) {
      return { kind: 'wall', r: 2.25, y: Math.max(0.46, py), angle: Math.atan2(pz, px), albedo: TRAV_WALL_ALBEDO, t };
    }
    if (r < 0.62 && py < 1.48) {
      return { kind: 'wall', r: 0.65, y: py, angle: Math.atan2(pz, px), albedo: TRAV_WALL_ALBEDO, t };
    }
    // Perimeter codex plinth ring proxy (solid lower skirt occlusion around r=5.8)
    if (Math.abs(r - 5.8) < 0.34 && py < 1.12) {
      const ang = Math.atan2(pz, px);
      const pSlot = ((ang / TWO_PI) * 27 + 27) % 1;
      if (Math.abs(pSlot - 0.5) < 0.16) {
        return { kind: 'wall', r: 5.8, y: py, angle: ang, albedo: TRAV_WALL_ALBEDO, t };
      }
    }
    // Open oculus sky at top
    if (py >= 9.22 && r <= 2.90) {
      return { kind: 'oculus', r, y: py, angle: Math.atan2(pz, px), albedo: OCULUS_WARM, t };
    }
    // Dome ceiling shell
    const ceilY = domeCeilingY(r);
    if (r > 2.85 && py >= ceilY) {
      return { kind: 'coffer', r: Math.min(r, 9.6), y: Math.min(ceilY, 9.0), angle: Math.atan2(pz, px), albedo: COFFER_PLASTER_ALBEDO, t };
    }
    // Cylindrical outer wall with 16 arched windows
    if (r >= 9.86) {
      const ang = Math.atan2(pz, px);
      if (isInWindowOpening(ang, py)) {
        return { kind: 'window', r: 9.86, y: py, angle: ang, albedo: WINDOW_DAY, t };
      }
      return { kind: 'wall', r: 9.6, y: clamp01((py - SANC_Y_MIN) / (SANC_Y_MAX - SANC_Y_MIN)) * (SANC_Y_MAX - SANC_Y_MIN) + SANC_Y_MIN, angle: ang, albedo: TRAV_WALL_ALBEDO, t };
    }
    t += step;
    if (t > maxT) break;
  }
  return { kind: 'oculus', r: 0, y: 9.2, angle: 0, albedo: OCULUS_WARM, t: maxT };
}

function bakeSanctuary() {
  const count = SANC_NA * SANC_NY * SANC_NR;
  const skyVis = new Float32Array(count);
  const sunVis = new Float32Array(count);
  const bounce0 = Array.from({ length: count }, () => [0, 0, 0]);

  const idxOf = (ia, iy, ir) => (ia * SANC_NY + iy) * SANC_NR + ir;
  const posOf = (ia, iy, ir) => {
    const r = SANC_R_MIN + (ir / (SANC_NR - 1)) * (SANC_R_MAX - SANC_R_MIN);
    const maxY = Math.min(SANC_Y_MAX, domeCeilingY(r) - 0.14);
    const y = SANC_Y_MIN + (iy / (SANC_NY - 1)) * Math.max(0.2, maxY - SANC_Y_MIN);
    const ang = (ia / SANC_NA) * TWO_PI;
    return { x: Math.cos(ang) * r, y, z: Math.sin(ang) * r, r, ang };
  };

  for (let ia = 0; ia < SANC_NA; ia++) {
    for (let iy = 0; iy < SANC_NY; iy++) {
      for (let ir = 0; ir < SANC_NR; ir++) {
        const id = idxOf(ia, iy, ir);
        const p = posOf(ia, iy, ir);

        let openSum = 0;
        let upperCount = 0;
        let winSum = 0;
        let oculusSum = 0;
        for (let d = 0; d < DIRS_SANCTUARY.length; d++) {
          const dir = DIRS_SANCTUARY[d];
          if (dir[1] >= -0.05) upperCount += 1;
          const hit = traceSanctuary(p.x, p.y, p.z, dir);
          if (hit.kind === 'oculus') {
            openSum += 1.0;
            oculusSum += 1.0;
          } else if (hit.kind === 'window') {
            openSum += 0.85;
            winSum += 1.0;
          }
        }
        const sv = clamp01((openSum / Math.max(1, upperCount)) * 2.2);
        // Emphasize dramatic museum contrast: recessed plinth bases & dais rim dip clearly
        const plinthDip = Math.exp(-Math.pow((p.r - 5.8) / 0.82, 2)) * Math.exp(-Math.max(0, p.y - 0.42) * 1.45) * 0.34;
        const daisDip = Math.exp(-Math.pow((p.r - 2.28) / 0.42, 2)) * Math.exp(-Math.max(0, p.y - 0.42) * 1.8) * 0.22;
        const domeRimDip = p.y > 5.8 && p.r > 5.2 ? clamp01((p.r - 5.2) / 4.2) * 0.24 : 0;
        const svAdj = clamp01(sv + 0.16 - plinthDip - daisDip - domeRimDip);
        skyVis[id] = svAdj;

        // Direct diagonal oculus sun shaft visibility
        const sunHit = traceSanctuary(p.x, p.y, p.z, OCULUS_SUN_DIR);
        const distFromShaft = Math.hypot(
          p.x - (p.y - 0.42) * 0.26 + 0.20,
          p.z - (p.y - 0.42) * 0.11
        );
        const shaftMask = clamp01(1.0 - Math.max(0, distFromShaft - 1.5) / 2.6);
        const directSun = sunHit.kind === 'oculus' ? Math.max(shaftMask, 0.32) : (sunHit.kind === 'window' ? 0.65 : shaftMask * 0.22);
        sunVis[id] = clamp01(directSun);

        const ocFrac = oculusSum / Math.max(1, upperCount);
        const winFrac = winSum / Math.max(1, upperCount);
        bounce0[id] = [
          OCULUS_WARM[0] * (ocFrac * 2.2 + directSun * 0.92) + WINDOW_DAY[0] * winFrac * 1.9,
          OCULUS_WARM[1] * (ocFrac * 2.2 + directSun * 0.92) + WINDOW_DAY[1] * winFrac * 1.9,
          OCULUS_WARM[2] * (ocFrac * 2.2 + directSun * 0.92) + WINDOW_DAY[2] * winFrac * 1.9,
        ];
      }
    }
  }

  function sampleSanctuaryField(field, r, y, ang) {
    const uR = clamp01((r - SANC_R_MIN) / (SANC_R_MAX - SANC_R_MIN)) * (SANC_NR - 1);
    const uY = clamp01((y - SANC_Y_MIN) / (SANC_Y_MAX - SANC_Y_MIN)) * (SANC_NY - 1);
    const wrapA = (((ang % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI * SANC_NA;
    const ia0 = Math.floor(wrapA) % SANC_NA;
    const ia1 = (ia0 + 1) % SANC_NA;
    const fa = wrapA - Math.floor(wrapA);
    const ir0 = Math.floor(uR);
    const ir1 = Math.min(SANC_NR - 1, ir0 + 1);
    const fr = uR - ir0;
    const iy0 = Math.floor(uY);
    const iy1 = Math.min(SANC_NY - 1, iy0 + 1);
    const fy = uY - iy0;

    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const c00 = lerp3(field[idxOf(ia0, iy0, ir0)], field[idxOf(ia0, iy0, ir1)], fr);
    const c01 = lerp3(field[idxOf(ia0, iy1, ir0)], field[idxOf(ia0, iy1, ir1)], fr);
    const c10 = lerp3(field[idxOf(ia1, iy0, ir0)], field[idxOf(ia1, iy0, ir1)], fr);
    const c11 = lerp3(field[idxOf(ia1, iy1, ir0)], field[idxOf(ia1, iy1, ir1)], fr);
    return lerp3(lerp3(c00, c01, fy), lerp3(c10, c11, fy), fa);
  }

  const runSanctuaryBounce = (prevField, gain) => {
    const next = Array.from({ length: count }, () => [0, 0, 0]);
    for (let ia = 0; ia < SANC_NA; ia++) {
      for (let iy = 0; iy < SANC_NY; iy++) {
        for (let ir = 0; ir < SANC_NR; ir++) {
          const id = idxOf(ia, iy, ir);
          const p = posOf(ia, iy, ir);
          let acc = [0, 0, 0];
          const stride = 3;
          let nSamples = 0;
          for (let d = 0; d < DIRS_SANCTUARY.length; d += stride) {
            const hit = traceSanctuary(p.x, p.y, p.z, DIRS_SANCTUARY[d]);
            nSamples += 1;
            if (hit.kind === 'wall' || hit.kind === 'coffer') {
              const irr = sampleSanctuaryField(prevField, hit.r, hit.y, hit.angle);
              acc[0] += hit.albedo[0] * irr[0];
              acc[1] += hit.albedo[1] * irr[1];
              acc[2] += hit.albedo[2] * irr[2];
            }
          }
          const s = gain / Math.max(1, nSamples);
          next[id] = [acc[0] * s, acc[1] * s, acc[2] * s];
        }
      }
    }
    return next;
  };

  const bounce1 = runSanctuaryBounce(bounce0, 1.08);
  const bounce2 = runSanctuaryBounce(bounce1, 0.84);

  const data = [];
  for (let i = 0; i < count; i++) {
    const giR = bounce0[i][0] * 0.38 + bounce1[i][0] * 0.95 + bounce2[i][0] * 0.82;
    const giG = bounce0[i][1] * 0.38 + bounce1[i][1] * 0.95 + bounce2[i][1] * 0.82;
    const giB = bounce0[i][2] * 0.38 + bounce1[i][2] * 0.95 + bounce2[i][2] * 0.82;
    data.push(
      round3(skyVis[i]),
      round3(sunVis[i]),
      round3(clamp01(giR)),
      round3(clamp01(giG)),
      round3(clamp01(giB))
    );
  }

  // Dedicated 4-tier recessed dome coffer occlusion table (depth 0 = outer rim, 1 = deep recess)
  const cofferOcclusion = COFFER_TIERS.map((tier, idx) => {
    const tierFrac = idx / (COFFER_TIERS.length - 1); // 0=lower outer ring, 1=upper near oculus
    const baseSkyVis = 0.24 + tierFrac * 0.34;
    return {
      tier: idx,
      radius: tier.r,
      y: tier.y,
      rimSkyVis: round4(Math.min(0.92, baseSkyVis + 0.32)),
      midSkyVis: round4(baseSkyVis),
      recessSkyVis: round4(Math.max(0.09, baseSkyVis * 0.42)),
      warmBounceRGB: [
        round3(0.42 + tierFrac * 0.32),
        round3(0.36 + tierFrac * 0.26),
        round3(0.28 + tierFrac * 0.18),
      ],
    };
  });

  return {
    rMin: SANC_R_MIN,
    rMax: SANC_R_MAX,
    yMin: SANC_Y_MIN,
    yMax: SANC_Y_MAX,
    nr: SANC_NR,
    ny: SANC_NY,
    na: SANC_NA,
    floorY: 0.42,
    layout: 'flat_ia_iy_ir_[skyVis,sunVis,giR,giG,giB]',
    cofferOcclusion,
    data,
  };
}

function main() {
  const corridor = bakeCorridor();
  const sanctuary = bakeSanctuary();

  const payload = {
    version: 1,
    bounces: 2,
    generator: 'tools/bake_gi_probes.mjs',
    corridor,
    sanctuary,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload));
  const bytes = fs.statSync(OUT_PATH).size;

  // Quick sanity diagnostics
  const corrInner = corridor.data.slice((4 * 16 + 12) * 5, (4 * 16 + 12) * 5 + 5);
  const corrOpen = corridor.data.slice((6 * 16 + 4) * 5, (6 * 16 + 4) * 5 + 5);
  const sancPlinthBase = sanctuary.data.slice((0 * 9 * 10 + 0 * 10 + 5) * 5, (0 * 9 * 10 + 0 * 10 + 5) * 5 + 5);
  const sancCenterPool = sanctuary.data.slice((0 * 9 * 10 + 1 * 10 + 0) * 5, (0 * 9 * 10 + 1 * 10 + 0) * 5 + 5);
  const sancUpperRim = sanctuary.data.slice((0 * 9 * 10 + 7 * 10 + 8) * 5, (0 * 9 * 10 + 7 * 10 + 8) * 5 + 5);

  console.log('=== Offline 2-Bounce GI Probe Bake Complete ===');
  console.log(`Output:         ${path.relative(ROOT, OUT_PATH)} (${(bytes / 1024).toFixed(1)} KB)`);
  console.log(`Corridor grid:  ${corridor.nr}x${corridor.ny} = ${corridor.nr * corridor.ny} probes`);
  console.log(`  Inner cubby:  sky=${corrInner[0]} sun=${corrInner[1]} gi=[${corrInner[2]},${corrInner[3]},${corrInner[4]}]`);
  console.log(`  Open stair:   sky=${corrOpen[0]} sun=${corrOpen[1]} gi=[${corrOpen[2]},${corrOpen[3]},${corrOpen[4]}]`);
  console.log(`Sanctuary grid: ${sanctuary.nr}x${sanctuary.ny}x${sanctuary.na} = ${sanctuary.nr * sanctuary.ny * sanctuary.na} probes`);
  console.log(`  Plinth base:  sky=${sancPlinthBase[0]} sun=${sancPlinthBase[1]} gi=[${sancPlinthBase[2]},${sancPlinthBase[3]},${sancPlinthBase[4]}]`);
  console.log(`  Center pool:  sky=${sancCenterPool[0]} sun=${sancCenterPool[1]} gi=[${sancCenterPool[2]},${sancCenterPool[3]},${sancCenterPool[4]}]`);
  console.log(`  Upper rim:    sky=${sancUpperRim[0]} sun=${sancUpperRim[1]} gi=[${sancUpperRim[2]},${sancUpperRim[3]},${sancUpperRim[4]}]`);
}

main();
