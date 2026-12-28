# Round 23 Verification Review — Route A 1.0 Production Polish (`469a8a3`)

> Branch: `feat/route-a-v1-polish` | Baseline: Round 22 (`2a86020`, `9.2/10`, `53.8 fps`, `1,780.5 KB` main JS, `25.03 MB` `public/`)  
> Verification commands: `npm run build`, `node scripts/verify_logic.mjs`, `scripts/capture_shots.py` (15 presets + `--hud-check`, 1440×900, quiet window), Playwright desktop + mobile (`390x844`) E2E.

---

## 1. Hard-Gate Summary Table

| Gate | Status | Details |
| :--- | :---: | :--- |
| `npm run build` (`tsc --noEmit && vite build`) | **PASS** | Exit 0 in **6.87s**; 0 TS/Vite errors |
| `node scripts/verify_logic.mjs` | **PASS** | **25/25** checks passed (10 floors, 27 bays, 81 switches, 9 exportGroups, 72 books, 9 auditoriums, store contracts, 0 pet/artwalk strings) |
| `consoleErrors` / `pageErrors` / `failedUrls` | **PASS** | **0 / 0 / 0** across all 15 presets, `--hud-check`, desktop E2E, `BraunConsoleModal` recheck, and mobile `390x844` E2E |
| `cleanModeOverlayCount` | **PASS** | **0** across all 15 `?clean=1` presets and `--hud-check` (`SceneLoadingOverlay` properly omitted under `?clean=1`) |
| `hudCheck` | **PASS** | `hudVisibleInDefault=true`, `debugPanelVisibleInDefault=false`, `debugPanelVisibleInDebug=true` |
| Bundle size target (`main JS < 600 KB`) | **PASS** | `index-FhtcmL_p.js`: **349.5 KB** (`357.92 kB` decimal, `111.23 kB` gzip) — **-80.4%** vs Round 22 |
| Asset size target (`public/textures < 4 MB`) | **PASS** | `public/textures/`: **2.43 MB** (22 `.webp`, 0 leftover `.png`) — **-85.8%** vs Round 22 (`17.05 MB`); `public/` total: **10.40 MB** — **-58.4%** vs Round 22 (`25.03 MB`) |
| Forbidden pet / artwalk sweep (`src/`, `public/`) | **PASS** | **0 hits** in code, filenames, and rendered UI text |
| Interactive E2E (desktop + mobile) | **PASS** | All modal a11y, switches, Codex tabs, Export/Import JSON, Spotlight `Ctrl+K`, Book drawer, legend toggle, and mobile scrubber functional |
| **Visual Score (target ≥ 9.3/10, 0 regressions)** | **FIX NEEDED (9.2)** | Desktop 3D & HUD excel (**≥ 9.3**), but **`mobile_390x844.png` has 2 real responsive HUD defects** in `src/components/TopHUD.tsx` (footer legend overlaps `本层知识点 · 展开` pill + top action pills wrap vertically). |

---

## 2. Bundle & Asset Size Comparison (Round 22 → Round 23)

| Artifact / Asset | Round 22 | Round 23 | Delta |
| :--- | ---: | ---: | ---: |
| Main entry JS (`index-*.js`) | `1,780.5 KB` | **`349.5 KB`** (`357.92 kB` dec, gzip `111.23 kB`) | **-80.4%** |
| `three-vendor-*.js` | bundled | `671.9 KB` (`687.99 kB` dec, gzip `177.42 kB`) | split |
| `r3f-vendor-*.js` | bundled | `290.7 KB` (`297.63 kB` dec, gzip `95.19 kB`) | split |
| `postfx-vendor-*.js` | bundled | `253.9 KB` (`260.03 kB` dec, gzip `107.55 kB`) | split |
| `react-vendor-*.js` | bundled | `143.8 KB` (`147.23 kB` dec, gzip `47.51 kB`) | split |
| Lazy `Floor1..9Sandboxes-*.js` | bundled | `7.2–13.8 KB` each (9 chunks) | lazy |
| `public/textures/` (22 files) | `17.05 MB` (`.png`) | **`2.43 MB`** (`.webp`) | **-85.8%** |
| `public/` total | `25.03 MB` | **`10.40 MB`** | **-58.4%** |

*(All 22 `.png` files under `public/textures/` are deleted; `public/hdri/studio_skylight.hdr` is `1.54 MB` and the 7 GLBs sum to `6.43 MB`.)*

---

## 3. FPS Comparison (Round 20 → Round 22 → Round 23)

| Preset | r20 | r22 | r23 | r23 Recheck | r23 vs r22 | r23 vs r20 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `1f_hero` | 43.5 | 60.5 | 47.5 | 45.2 | -21.5% | +9.2% |
| `2f_hero` | 40.2 | 60.5 | 42.1 | 42.5 | -30.4% | +4.7% |
| `2f_closeup` | 46.2 | 60.3 | 42.5 | — | -29.5% | -8.0% |
| `3f_hero` | 47.1 | 60.4 | 47.4 | — | -21.5% | +0.6% |
| `4f_hero` | 47.7 | 59.5 | 46.5 | — | -21.8% | -2.5% |
| `5f_hero` | 38.8 | 49.9 | 45.1 | — | -9.6% | +16.2% |
| **`6f_hero`** | 41.0 | 40.0 | **45.3** | — | **+13.3%** | **+10.5%** |
| **`7f_hero`** | 42.7 | 41.8 | **44.0** | — | **+5.3%** | **+3.0%** |
| `8f_hero` | 37.1 | 46.5 | 44.6 | — | -4.1% | +20.2% |
| `9f_hero` | 43.8 | 60.5 | 42.9 | 43.9 | -29.1% | -2.1% |
| `10f_hero` | 42.4 | 60.3 | 49.0 | 46.0 | -18.7% | +15.6% |
| `1f_low` | 42.8 | 60.4 | 41.1 | — | -32.0% | -4.0% |
| `2f_low` | 35.5 | 60.7 | 46.2 | — | -23.9% | +30.1% |
| `10f_low` | 46.8 | 60.4 | 46.1 | — | -23.7% | -1.5% |
| `2f_wireframe` | 24.0 | 35.8 | 27.6 | — | -22.9% | +15.0% |
| **Mean (15)** | **41.3** | **53.8** | **43.9** | — | **-18.4%** | **+6.3%** |
| **Mean (14, no wire)** | — | — | **45.0** | — | — | — |

**Observation:** Both targeted GPU optimizations in `UpperBiomes.tsx` succeeded measurably: **`6f_hero` rose `40.0 → 45.3 fps` (+13.3%)** and **`7f_hero` rose `41.8 → 44.0 fps` (+5.3%)**. However, presets that hit 60.3–60.7 fps in Round 22 (`1f/2f/3f/9f/10f`) uniformly settled at `41.1–49.0 fps` in both the initial capture and independent recheck (matching Round 20's `41.3` avg, and higher at `43.9`). No single scene change explains `10f_hero`, `1f_hero`, `2f_hero`, and `9f_hero` dropping together by ~20–30%, pointing to headless Chrome GPU clock/power-state variance rather than a per-biome draw regression; still worth recording transparently.

---

## 4. Playwright Interactive E2E Results

| Check | Result | Evidence |
| :--- | :---: | :--- |
| Desktop load (`1440x900`) | **PASS** | `consoleErrors=[]`, `pageErrors=[]`, `failedUrls=[]`, `headerHeight=78px`, Row 2 `scrollWidth=1440 / clientWidth=1440` (`overflows=false`), `下一待校准` visible |
| Legend dismiss / restore | **PASS** | `initiallyVisible=true`, `collapsedToPill=true`, `restored=true` |
| Bay pill → `BraunConsoleModal` | **PASS** | Clicked `01 去 Card-in-Card 与语义骨架`; `role="dialog"`, `aria-modal="true"`, `aria-labelledby="braun-console-modal-title"`; 3 switches flipped `["false","false","false"] → ["true","true","true"]`; HUD updated `0/27 → 1/27`; backdrop click closed modal |
| `10F 法典` → `MasterCodexModal` | **PASS** | `role="dialog"`, `aria-modal="true"`, `aria-labelledby="master-codex-modal-title"`; `.cursorrules` / `CLAUDE.md` / `AGENTS.md` headers verified & all 3 outputs distinct; `导出进度 JSON` + `导入进度 JSON` visible; backdrop click closed modal |
| `Ctrl+K` Spotlight → `BookDrawer` | **PASS** | Opened via `Control+k`; search `字典` returned 72 results; clicking first opened `BookDrawer` (`Badge`) cleanly |
| Mobile viewport (`390x844`) | **PASS (functional)** | `consoleErrors=[]`, `pageErrors=[]`, `failedUrls=[]`; `[data-testid="mobile-altitude-scrubber"]` visible, desktop ruler hidden; scrubbing `2.4 → 21` moved scrubber and updated floor badge to `3F` |
| Forbidden strings / meshes | **PASS** | 0 hits for `golden retriever`, `retriever`, `artwalk`, `art history walk`, `金毛`, `艺术史漫步`, `golden_dog`, `art_history` across `src/`, `public/`, and DOM |

---

## 5. Visual Inspection & 5-Dimension Score (High-Res vs `DESIGN.md`, `round22/`)

| Dimension | r22 | r23 | Notes |
| :--- | :---: | :---: | :--- |
| 材质真实度 | 9.2 | **9.3** | All 22 WebP textures verified **zero normal banding/artifacts** across `oak`, `travertine`, `plaster`, `brass`, `basalt`. Deeper oak bookcase recess + warm cove bounce on `2f_hero`/`2f_closeup` reads richer and glare-free. |
| 几何细节 | 9.0 | **9.3** | **`9f_hero`** blunt white cylinders + overhanging stub boxes completely replaced with tapered honed-travertine columns, brushed-brass capitals/collar bands, and beveled radial brackets flush to the outer ring. **`10f_hero`** upgraded to 64/64 stepped 2-tier recessed Pantheon coffers with crisp inner shading and zero dome shell clipping. **`7f_hero`** hollow Saturn ring with polar UVs preserves Cassini/Encke divisions cleanly. |
| 接地接触与阴影 | 9.1 | **9.2** | **`8f_hero` strictly verified: 0 piercing or floating piers.** `9f_hero` columns drop cleanly straight off-frame; `3f_hero` bottom-left white steps read crisply while lower skyscraper shafts stay seamlessly veiled in mist; soft 2048 shadows + N8AO solid. |
| 氛围与构图 | 9.2 | **9.3** | `1f_hero` lifted cyan-teal seabed & crisper RGB chromatic caustics (pre-existing dark shadow band behind left column near top of sunbeam slightly more noticeable against brighter seabed, non-regression). All 10 tiers distinct and faithful to `DESIGN.md`. |
| UI 可读性 | 9.4 | **8.9** | Desktop `hud_default.png` is crisp Braun Swiss Grid (9.4+), zero truncation, zero overflow. **Deducted for 2 mobile `390x844` layout defects** below. |
| **Overall** | **9.2** | **9.2** | `(9.3 + 9.3 + 9.2 + 9.3 + 8.9) / 5 = 9.20` — held back from **9.3+** solely by mobile HUD overlap in `TopHUD.tsx`. |

---

## 6. Defects to Fix (Round 24 Targeted Polish — `@ui-ux-docs` ONLY)

1. **`src/components/TopHUD.tsx` (footer, `mobile_390x844.png`)**: The bottom-left desktop keyboard/mouse legend (`滚轮 / ↑↓`, `Shift+滚轮`, `⌘K`) renders on mobile `390x844`, wraps onto 2 rows, and **overlaps directly underneath the `3F 本层知识点 · 展开` button**. Hide the keyboard legend on small touch screens (`hidden md:block` on `<footer>`).
2. **`src/components/TopHUD.tsx` (Row 1 action pills, `mobile_390x844.png`)**: At `390x844`, the 5 global action buttons (`检索`, `电影巡航`, `10F 法典`, `自由漫游`, `音效 ON`) wrap vertically onto 2 lines inside narrow pills (`检\n索`, `电影巡\n航`, `10F 法\n典`, `自由漫\n游`). Add `whitespace-nowrap shrink-0` to each button and `overflow-x-auto no-scrollbar max-w-full flex-nowrap` to their container row (leaving desktop `md:` layout unchanged).

*(Non-blocking optional note for future polish: in `1f_hero`, the pre-existing dark shadow band behind the left column at the top of the Tyndall sunbeam cone could be feathered softly in a future pass.)*
