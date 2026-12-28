# Art Direction Review — `v2_iter3`

**Branch:** `feat/babel-20f-world` (`b027ffe`)  
**Verdict:** **HOLD — DISPATCH TARGETED `v2_iter4` (8.63 / 10, target >= 9.0)** — MASSIVE progress! UI/HUD/mobile jumped to **9.6/10**, ALL Playwright E2E checks passed **100%** (including strict `20F` ruler jump & canvas-click `BookExcerptDrawer` + `Esc`/backdrop!), Pilgrim scarf clipping & red handrail glints are **100% GONE**, and `1f_hero`/`11f_hero`/`1f_low`/`7f_low`/`20f_low` look museum-grade! Only **3 tiny surgical defects** (`7f_closeup` riser regression, `20f_hero` lantern profile, and framing offsets on `3f`/`5f`/`15f`/`19f` hero landmarks) stand between us and a clean **`>= 9.2/10`** pass in `v2_iter4`.

## 3-Round Progression Table

| Metric / Dimension | `v2_iter1` (`8de2a55`) | `v2_iter2` (`1a8ad27`) | `v2_iter3` (`b027ffe`) |
|---|---:|---:|---:|
| Main JS (`index-*.js`) | `228.0 KB` | `232.7 KB` | `232.9 KB` |
| `public/` total size | `10.40 MB` | `10.40 MB` | `10.40 MB` |
| Avg FPS (14 shots) | `58.1 fps` (culled) | `44.3 fps` | **`44.9 fps`** (`40.4–49.7`) |
| `cleanModeOverlayCount` | `0` | `0` | **`0`** |
| Console / Page / Failed URLs | `0` / `0` / `0` | `0` / `0` / `0` | **`0` / `0` / `0`** |
| E2E Strict `20F` Ruler Jump | FAIL (`19F`) | FAIL (`19F`) | **PASS (`20F · 博尔赫斯无限巴别穹顶`)** |
| E2E Canvas-Click `BookExcerptDrawer` | FAIL | FAIL | **PASS (`7f_closeup`, Esc & backdrop)** |
| Mobile `390x844` Overlap | `false` | `false` | **`false`** |
| 画风辨识度与美学高级感 | 5.2 | 7.6 | **8.6** |
| 提灯旅人造型与踩阶贴合度 | 4.0 | 7.2 | **8.7** |
| 建筑骨架与拱门仪式感 | 5.0 | 8.2 | **8.5** |
| 20层文学意境与地标叙事 | 5.2 | 6.8 | **7.6** |
| 光影层次与性能稳态 | 7.8 | 8.2 | **8.8** |
| 极简文学UI与移动端适配 | 7.4 | 8.1 | **9.6** |
| **6-Dimension Average** | **5.77** | **7.68** | **8.63** |

## Round 2 Defect Verification

- **Scarf Z-clipping & red shoulder stub (`@engine-pilgrim`):** **VERIFIED FIXED** (clean brushed-bronze capelet hem + smooth ivory-parchment capelet in every shot!)
- **Red handrail glint (`@styles-biomes`):** **VERIFIED FIXED** (champagne-gold speculars on `3f`/`5f`!)
- **Invalid Tailwind v3 opacity utilities (`@shell-world`):** **VERIFIED FIXED** (`hud_default.png` & `mobile_390x844.png` are **10/10** razor-sharp museum signage!)
- **Strict `20F` jump (`@shell-world` / `@engine-pilgrim`):** **VERIFIED FIXED** (`20F · 博尔赫斯无限巴别穹顶 | 纯白圣殿`)
- **`11f_hero` terracotta arch + cloud terraces:** **VERIFIED** (lovely dreamy composition!)

---

## Laser-Targeted `v2_iter4` Final Fixes (`@shell-world` is DONE — no changes needed!)

### `@engine-pilgrim`

1. **[P0 Regression] `7f_closeup.png` blocked by upper stair riser (`src/scene/PilgrimCameraRig.tsx`)**
   - **Evidence:** Pulling `7f_closeup` forward to `camA = a + 0.72` tucked the camera right behind a vertical travertine tread slab, blocking 75% of the frame!
   - **Fix:** Place `7f_closeup` at an unobstructed angle **slightly above/beside** the stair edge (e.g. rear-3/4 elevated `camA = a - 0.56, camR = 5.18, camY = treadTopY + 1.44 -> target treadTopY + 0.90`, or front-3/4 `camA = a + 0.44, camR = 5.65, camY = treadTopY + 1.56` clear of risers!) framing the Pilgrim head-to-boots + brass lantern + oak books cleanly!

2. **[HIGH] `20f_hero.png` lantern profile (`src/scene/PilgrimCameraRig.tsx`, `src/scene/LanternPilgrim.tsx`)**
   - **Evidence:** In `20f_hero.png` the Pilgrim faces the lectern (`-PI/2`), so from `[1.65, y+1.92, -4.95]` the lantern (`-X`) sits right against the white capelet back. Notice how clean it already reads in `20f_low.png`!
   - **Fix:** Shift `20f_hero` `camPos` slightly toward `-Z`/`+X` (`[3.45, SANCTUARY_Y + 2.02, -4.85] -> [1.45, SANCTUARY_Y + 2.08, 0.0]`) OR extend the lantern forward slightly when `isAtSanctuary` so the glowing brass lantern reads cleanly *ahead in profile* beside the Pilgrim!

### `@styles-biomes`

3. **[HIGH] Center 4 hero landmarks right inside the open camera sightline (`src/scene/biomes/LiteraryBiomes.tsx`)**
   - **`15f_hero.png`:** Saturn's ring edge is **literally peeking into the far top-right corner!** Shift Saturn slightly **left/down** (reduce `satA` by `~0.42 rad`, `y ≈ 2.2m`) so the **FULL hollow Cassini-division ringed Saturn + blazing golden Sun** sit cleanly in the open right-center void!
   - **`19f_hero.png`:** The luminous accretion halo is **literally peeking into the bottom-right corner behind the oak rim!** Lift the singularity **`+2.4m` upward** and shift **left into the open sky** (`angle` closer to center-right) + remove/hide the single stray floating vertical beige rectangle in mid-air on the right!
   - **`3f_hero.png`:** The **flat hard-edged dark oval discs** under the ink pines look like floating manhole covers in pure white fog! Replace those solid black oval discs with **soft mist-faded rocky crag mounds / translucent ink-wash mountain ridges** rising cleanly into the right-side vista (`y = -1.5..+6.5m`)!
   - **`5f_hero.png`:** Shift the hero **vermilion Torii gate** slightly **right** (`+0.35 rad`) out from behind the Pilgrim's left shoulder so the entire graceful red lintel + **snow-capped Mt. Fuji silhouette** frame clearly in the open right-side indigo-wave vista!

## Representative Captures Inspected (`high` resolution)
- `1f_hero.png`, `3f_hero.png`, `7f_closeup.png`, `11f_hero.png`, `hud_default.png` (copied to brain dir)
- Plus all remaining 11 shots: `5f_hero.png`, `7f_hero.png`, `15f_hero.png`, `19f_hero.png`, `20f_hero.png`, `portal_arch.png`, `1f_low.png`, `7f_low.png`, `20f_low.png`, `7f_wireframe.png`, `mobile_390x844.png`.
