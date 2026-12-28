#!/usr/bin/env node
/**
 * Zero-dependency pure data & contract sanity check for Frontend Babel Cosmic 10F.
 * Usage: node scripts/verify_logic.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const results = [];
let failures = 0;

function check(label, ok, detail = '') {
  results.push({ label, ok, detail });
  if (!ok) failures++;
  const tag = ok ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${label}${detail ? ` — ${detail}` : ''}`);
}

// 1. Visual tokens geometry invariants
const tokensSrc = read('src/scene/visualTokens.ts');
const readTokenNum = (name) => {
  const m = tokensSrc.match(new RegExp(`\\b${name}:\\s*([0-9]+(?:\\.[0-9]+)?)`));
  return m ? Number(m[1]) : null;
};

check('visualTokens.spiral.totalFloors === 10', readTokenNum('totalFloors') === 10, `got ${readTokenNum('totalFloors')}`);
check('visualTokens.spiral.floorHeight === 10.5', readTokenNum('floorHeight') === 10.5, `got ${readTokenNum('floorHeight')}`);
check('visualTokens.spiral.stairRadius === 4.8', readTokenNum('stairRadius') === 4.8, `got ${readTokenNum('stairRadius')}`);
check('visualTokens.spiral.specimenRadius === 7.2', readTokenNum('specimenRadius') === 7.2, `got ${readTokenNum('specimenRadius')}`);
check('visualTokens.spiral.ribbonRadius === 9.2', readTokenNum('ribbonRadius') === 9.2, `got ${readTokenNum('ribbonRadius')}`);
check('visualTokens.spiral.observatoryRadius === 11.2', readTokenNum('observatoryRadius') === 11.2, `got ${readTokenNum('observatoryRadius')}`);

// 2. Floors (10 tiers, 1F..10F, index 0..9)
const floorsSrc = read('src/data/floors.ts');
const floorEntries = [...floorsSrc.matchAll(/index:\s*(\d+),\s*id:\s*'(\d+F)'/g)].map((m) => ({
  index: Number(m[1]),
  id: m[2],
}));
check('FLOORS count === 10', floorEntries.length === 10, `got ${floorEntries.length}`);
const expectedFloorIds = Array.from({ length: 10 }, (_, i) => `${i + 1}F`);
const floorsSequential =
  floorEntries.length === 10 &&
  floorEntries.every((f, i) => f.index === i && f.id === expectedFloorIds[i]);
check('FLOORS indices 0..9 map strictly to 1F..10F', floorsSequential, floorEntries.map((f) => `${f.index}:${f.id}`).join(', '));

// 3. Bays (27 total, 3 per floor 1F..9F, unique IDs, 3 switches P0/P1/P2, 9 exportGroups)
const baysSrc = read('src/data/bays.ts');
const bayBlockStart = baysSrc.indexOf('export const BAYS');
const bayBody = bayBlockStart >= 0 ? baysSrc.slice(bayBlockStart) : baysSrc;
const bayMatches = [...bayBody.matchAll(/id:\s*'(\d+F-[ABC])',\s*\r?\n\s*floor:\s*'(\d+F)'/g)];
const bayIds = bayMatches.map((m) => m[1]);
const bayFloors = bayMatches.map((m) => m[2]);
const uniqueBayIds = new Set(bayIds);
check('BAYS count === 27', bayMatches.length === 27, `got ${bayMatches.length}`);
check('BAYS IDs are unique', uniqueBayIds.size === 27, `unique ${uniqueBayIds.size}`);

const bayFloorCounts = {};
for (const f of bayFloors) bayFloorCounts[f] = (bayFloorCounts[f] ?? 0) + 1;
const contentFloors = Array.from({ length: 9 }, (_, i) => `${i + 1}F`);
const threeBaysPerFloor = contentFloors.every((f) => bayFloorCounts[f] === 3);
check('BAYS distribution: 3 per content floor (1F–9F)', threeBaysPerFloor, JSON.stringify(bayFloorCounts));

const exportGroups = [...bayBody.matchAll(/exportGroup:\s*'([^']+)'/g)].map((m) => m[1]);
const uniqueExportGroups = new Set(exportGroups);
check('BAYS all define exportGroup (27 entries)', exportGroups.length === 27, `got ${exportGroups.length}`);
check('Codex exportGroups count === 9', uniqueExportGroups.size === 9, `got ${uniqueExportGroups.size}`);

const switchTiers = [...bayBody.matchAll(/tier:\s*'(P[012])'/g)].map((m) => m[1]);
const p0Count = switchTiers.filter((t) => t === 'P0').length;
const p1Count = switchTiers.filter((t) => t === 'P1').length;
const p2Count = switchTiers.filter((t) => t === 'P2').length;
check(
  'BAYS switches: 81 total (27 P0 + 27 P1 + 27 P2)',
  switchTiers.length === 81 && p0Count === 27 && p1Count === 27 && p2Count === 27,
  `total=${switchTiers.length} P0=${p0Count} P1=${p1Count} P2=${p2Count}`
);

// 4. Books (72 total, 8 per floor 1F..9F, unique IDs)
const booksSrc = read('src/data/books.ts');
const bookBlockStart = booksSrc.indexOf('export const BOOKS');
const bookBody = bookBlockStart >= 0 ? booksSrc.slice(bookBlockStart) : booksSrc;
const bookMatches = [...bookBody.matchAll(/id:\s*'(book-\d+)',\s*\r?\n\s*index:\s*'(\d+)',\s*\r?\n\s*floor:\s*'(\d+F)'/g)];
const bookIds = new Set(bookMatches.map((m) => m[1]));
const bookFloorCounts = {};
for (const m of bookMatches) bookFloorCounts[m[3]] = (bookFloorCounts[m[3]] ?? 0) + 1;
check('BOOKS count === 72', bookMatches.length === 72, `got ${bookMatches.length}`);
check('BOOKS IDs are unique', bookIds.size === 72, `unique ${bookIds.size}`);
check(
  'BOOKS distribution: 8 per content floor (1F–9F)',
  contentFloors.every((f) => bookFloorCounts[f] === 8),
  JSON.stringify(bookFloorCounts)
);

// 5. Auditoriums (9 total, 1 per floor 1F..9F)
const audSrc = read('src/data/auditoriums.ts');
const audBlockStart = audSrc.indexOf('export const AUDITORIUMS');
const audBody = audBlockStart >= 0 ? audSrc.slice(audBlockStart) : audSrc;
const audMatches = [...audBody.matchAll(/id:\s*'([^']+)',\s*\r?\n\s*floor:\s*'(\d+F)'/g)];
const audIds = new Set(audMatches.map((m) => m[1]));
const audFloors = new Set(audMatches.map((m) => m[2]));
check('AUDITORIUMS count === 9', audMatches.length === 9, `got ${audMatches.length}`);
check('AUDITORIUMS IDs are unique', audIds.size === 9, `unique ${audIds.size}`);
check(
  'AUDITORIUMS cover every floor 1F–9F',
  contentFloors.every((f) => audFloors.has(f)),
  [...audFloors].sort().join(', ')
);

// 6. Store & Codex contract checks
const storeSrc = read('src/store/useLibraryStore.ts');
check(
  "CodexFormat includes 'cursor' | 'claude' | 'agents'",
  storeSrc.includes("'cursor' | 'claude' | 'agents'")
);
check('cameraTelemetry includes requestedAltitudeY', storeSrc.includes('requestedAltitudeY'));
check('useLibraryStore exposes flyToNextUncalibrated', storeSrc.includes('flyToNextUncalibrated'));
check('useLibraryStore exposes importProgress', storeSrc.includes('importProgress'));

// 7. Forbidden legacy references check across src/
const forbiddenPatterns = [/golden\s*retriever/i, /art\s*history\s*walk/i, /\bartwalk\b/i];
const hits = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(ts|tsx|js|mjs|css|html)$/i.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      for (const re of forbiddenPatterns) {
        if (re.test(content)) {
          hits.push(`${path.relative(ROOT, full)} matched ${re}`);
        }
      }
    }
  }
}
walk(path.join(ROOT, 'src'));
check('No forbidden pet/artwalk references in src/', hits.length === 0, hits.join('; '));

console.log(`\nSummary: ${results.length - failures}/${results.length} checks passed.`);
if (failures > 0) {
  process.exit(1);
}
