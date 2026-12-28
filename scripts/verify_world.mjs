import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function exists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

const errors = [];
const warnings = [];

function check(condition, message) {
  if (!condition) {
    errors.push(message);
  }
}

// 1. Verify SPIRAL_CONFIG.totalFloors === 20
const contracts = readText('src/world/contracts.ts');
const totalFloorsMatch = contracts.match(/totalFloors:\s*(\d+)/);
const totalFloors = totalFloorsMatch ? Number(totalFloorsMatch[1]) : -1;
check(totalFloors === 20, `Expected SPIRAL_CONFIG.totalFloors === 20, got ${totalFloors}`);

// 2. Verify literature20f.ts structure
const lit = readText('src/world/literature20f.ts');

// 2a. All 20 floor IDs 1F..20F
const floorIdsFound = [];
for (let i = 1; i <= 20; i++) {
  const re = new RegExp(`id:\\s*'${i}F'`);
  if (re.test(lit)) {
    floorIdsFound.push(`${i}F`);
  }
}
check(
  floorIdsFound.length === 20,
  `Expected 20 floors (1F..20F), found ${floorIdsFound.length}: ${floorIdsFound.join(', ')}`
);

// 2b. All 20 floor indices 0..19
const indicesFound = new Set();
for (const m of lit.matchAll(/index:\s*(\d+)/g)) {
  indicesFound.add(Number(m[1]));
}
for (let i = 0; i < 20; i++) {
  check(indicesFound.has(i), `Missing floor index: ${i}`);
}

// 2c. All 5 Acts (actIndex 0..4)
const actIndices = new Set();
for (const m of lit.matchAll(/actIndex:\s*(\d+)/g)) {
  actIndices.add(Number(m[1]));
}
check(
  actIndices.size === 5 && [0, 1, 2, 3, 4].every((i) => actIndices.has(i)),
  `Expected 5 Acts (actIndex 0..4), found: ${[...actIndices].sort().join(', ')}`
);

// 2d. Act portals on 5F, 9F, 13F, 17F
const portalMatches = [...lit.matchAll(/hasActPortal:\s*true/g)];
check(
  portalMatches.length === 4,
  `Expected 4 Act portals (5F, 9F, 13F, 17F), found ${portalMatches.length}`
);

// 2e. All 7 ArtStyleId values used
const requiredStyles = [
  'ink_blueprint',
  'ukiyoe',
  'impressionist',
  'bauhaus_halftone',
  'cinematic_pbr',
  'cubist_prism',
  'pure_sanctuary',
];
const usedStyles = new Set();
for (const m of lit.matchAll(/artStyle:\s*'([a-z_]+)'/g)) {
  usedStyles.add(m[1]);
}
for (const style of requiredStyles) {
  check(usedStyles.has(style), `ArtStyle '${style}' is not used in literature20f.ts`);
}

// 2f. Book count >= 60 and unique book IDs
const bookIds = [...lit.matchAll(/id:\s*'(b\d{2}-[a-z0-9-]+)'/g)].map((m) => m[1]);
const uniqueBookIds = new Set(bookIds);
check(bookIds.length >= 60, `Expected >= 60 literary books, found ${bookIds.length}`);
check(
  uniqueBookIds.size === bookIds.length,
  `Duplicate book IDs detected (${bookIds.length} total, ${uniqueBookIds.size} unique)`
);

// 3. Scan active v2 files for forbidden frontend-curriculum or pet/dog strings
const activeV2Files = [
  'index.html',
  'src/App.tsx',
  'src/world/contracts.ts',
  'src/world/literature20f.ts',
  'src/store/useWorldStore.ts',
  'src/components/LiteraryHUD.tsx',
  'src/components/LiteraryRuler.tsx',
  'src/components/BookExcerptDrawer.tsx',
  'src/components/DirectorDebugPanel.tsx',
];

const forbiddenPatterns = [
  { label: 'Card-in-Card', re: /Card-in-Card/i },
  { label: '.cursorrules', re: /\.cursorrules/i },
  { label: '已飞升典籍', re: /已飞升典籍/ },
  { label: 'CLAUDE.md', re: /CLAUDE\.md/i },
  { label: 'golden retriever', re: /golden\s*retriever/i },
  { label: '金毛', re: /金毛/ },
  { label: '柴犬/小狗/宠物', re: /柴犬|小狗|宠物|哈士奇|柯基/ },
  { label: 'English word dog', re: /\bdogs?\b/i },
  { label: 'English word puppy', re: /\bpupp(y|ies)\b/i },
  { label: 'English word pet', re: /\bpets?\b/i },
];

let scannedCount = 0;
for (const rel of activeV2Files) {
  if (!exists(rel)) {
    warnings.push(`Skipped missing file: ${rel}`);
    continue;
  }
  const content = readText(rel);
  scannedCount += 1;
  for (const pat of forbiddenPatterns) {
    if (pat.re.test(content)) {
      errors.push(`Forbidden string (${pat.label}) found in ${rel}`);
    }
  }
}

// 4. Print summary
console.log('=== BABEL 20F World Verification ===');
console.log(`totalFloors:  ${totalFloors}`);
console.log(`floorsFound:  ${floorIdsFound.length} (1F..20F)`);
console.log(`actsFound:    ${actIndices.size}`);
console.log(`actPortals:   ${portalMatches.length}`);
console.log(`artStyles:    ${usedStyles.size}/7 (${[...usedStyles].join(', ')})`);
console.log(`booksTotal:   ${bookIds.length} (${uniqueBookIds.size} unique)`);
console.log(`v2Scanned:    ${scannedCount} files`);

if (warnings.length > 0) {
  for (const w of warnings) console.warn(`WARN: ${w}`);
}

if (errors.length > 0) {
  console.error('\nFAILURES:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('\nPASS: All 20F world integrity checks succeeded.');
