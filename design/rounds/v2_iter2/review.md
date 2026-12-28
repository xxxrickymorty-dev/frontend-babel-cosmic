# Art Direction Review — `v2_iter2`

**Branch:** `feat/babel-20f-world` (`1a8ad27`)  
**Verdict:** **FAIL (MANDATORY `v2_iter2` POLISH REJECTION)** — Every Round 1 P0 architectural/normal blocker is verified fixed (+1.91 avg leap: `5.77 -> 7.68`), and `20f_hero`/`20f_low`/`1f_low`/`7f_low` now shine! One final film/gallery-grade polish round (`v2_iter3`) is required to eliminate scarf/lantern clipping, frame hero landmarks directly in each camera sightline, remove remaining rail specular dots, and fix invalid Tailwind opacity classes on the frosted HUD/ruler.

## Round 1 Defect Verification Matrix

| Round 1 Defect | Owner | Status in `v2_iter2` |
|---|---|---|
| Disappearing `InstancedMesh` shelves/treads/balusters/books | `@engine-pilgrim` | **VERIFIED FIXED** (all 14 shots render complete architecture!) |
| Inverted `hoodGeo` normals (black oval back of skull) | `@engine-pilgrim` | **VERIFIED FIXED** (clean closed hood in all 14 shots!) |
| Hidden lantern behind Pilgrim | `@engine-pilgrim` | **VERIFIED FIXED** (warm brass lantern crowns right silhouette in hero/low shots; minor `20f_hero` clip remains) |
| `7f_closeup` baluster slicing Pilgrim | `@engine-pilgrim` | **VERIFIED FIXED** (unobstructed portrait; pull back slightly for boots) |
| `20f_hero` handrail & corner Pilgrim obstruction | `@engine-pilgrim` | **VERIFIED FIXED** (`20f_hero` is now museum-grade!) |
| `20f_low` floating brass rods/cones & encroaching arch | `@engine-pilgrim` / `@styles-biomes` | **VERIFIED FIXED** (`20f_low` is spotless!) |
| Dark `8F`/`9F`/`14F` inter-floor bleed | `@styles-biomes` | **VERIFIED FIXED** (`7f`, `11f`, `15f` skies are 100% clean!) |
| `19f_hero` harsh neon RGB fringing | `@styles-biomes` | **VERIFIED FIXED** (refined crisp brass!) |
| `20F` ruler label truncation (`博尔赫斯穹顶`) | `@shell-world` | **VERIFIED FIXED** |
| Mobile scrubber polarity (`20F` top -> `1F` bottom + thumb badge) | `@shell-world` | **VERIFIED FIXED** |
| Camera mode toggle E2E (`data-testid="camera-mode-toggle"`) | `@shell-world` | **VERIFIED FIXED** (`跟随旅人` <-> `自由环视`) |
| `rulerJumps["20F"]` settling at `19F · 引力奇点` | `@engine-pilgrim` / `@shell-world` | **OPEN** (old E2E regex falsely matched `"20F"` inside `"BABEL · 20F"`!) |
| Translucent `LiteraryRuler` & epigraph contrast | `@shell-world` | **OPEN** (`bg-[#0C1119]/88` is invalid Tailwind v3 syntax, dropped silently!) |

## Build, Asset & Performance Snapshot

| Metric | `v2_iter1` | `v2_iter2` | Status |
|---|---:|---:|---|
| `npm run build` | exit `0` (`6.99s`) | exit `0` (`8.47s`) | PASS |
| Main JS (`index-*.js`) | `228.0 KB` | `232.7 KB` | PASS |
| `public/` total size | `10.40 MB` | `10.40 MB` | PASS |
| `verify_world.mjs` | PASS | PASS | PASS |
| Avg FPS (14 shots, FULL geometry) | `58.1 fps` (culled) | **`44.3 fps`** (`41.8–47.1`) | PASS |
| `cleanModeOverlayCount` | `0` | `0` | PASS |
| Console / Page / Failed URLs | `0` / `0` / `0` | `0` / `0` / `0` | PASS |
| Mobile `390x844` Overlap | `false` | `false` | PASS |
| Forbidden Strings (Curriculum / Pet) | `0` / `0` | `0` / `0` | PASS |

## 6-Dimension Artistic Scorecard

| Dimension | `v2_iter1` | `v2_iter2` | Notes |
|---|---:|---:|---|
| 画风辨识度与美学高级感 | 5.2 | **7.6** | Vastly cleaner outlines & brass; docked for tiny red rail glint on `3f`/`5f`, dark inner bevel on `portal_arch`, slightly milky `7f`. |
| 提灯旅人造型与踩阶贴合度 | 4.0 | **7.2** | Hood & lantern silhouette leap! Docked for **red scarf clipping through white cowl/cloak back**, `20f_hero` lantern piercing shoulder back, red arm stub on `7f_closeup`, overly bright unshaded white cowl/hood. |
| 建筑骨架与拱门仪式感 | 5.0 | **8.2** | Full spiral continuity & gorgeous `20f_hero`/`20f_low`! Docked for dark `portal_arch` inner bevel/diagonal bookcase sightline, slight boot crop in `7f_closeup`, `20F` jump landing at `19F`. |
| 20层文学意境与地标叙事 | 5.2 | **6.8** | Zero sky bleed! Docked because hero landmarks sit outside camera sightlines or feel bare (`3f` bare black trunk arcs, `5f` silver pipe wave rims + Torii off-frame, `11f` airship hidden, `15f` beige cue-ball sun + Saturn off-frame, `19f` empty black void on right). |
| 光影层次与性能稳态 | 7.8 | **8.2** | Rock-solid `44.3 fps` avg with 100% geometry rendered, zero errors, crisp travertine/oak lighting. |
| 极简文学UI与移动端适配 | 7.4 | **8.1** | Great mobile polarity & zero truncation; docked for dropped Tailwind `/88` & `/92` opacity utilities leaving frosted panels near-transparent. |
| **Average** | **5.77** | **7.68** | **Target `>= 9.0` in `v2_iter3`** |

---

## Deeper Film/Gallery-Grade Critiques (`v2_iter3` Polish Dispatch)

### `@engine-pilgrim`

1. **[HIGH] Pilgrim scarf Z-clipping, shoulder stub, lantern clip in `20f_hero` & hood tone (`src/scene/LanternPilgrim.tsx`)**
   - **Evidence:** Every rear shot (`1f_hero`, `3f_hero`, `5f_hero`, `7f_hero`, `11f_hero`, `15f_hero`, `19f_hero`, `1f_low`, `7f_low`, `mobile_390x844`) shows a **jagged crimson scarf polygon clipping straight through the white capelet back and outer cloak**! On `7f_closeup.png`, a round terracotta arm cylinder pokes through the side of the white cowl; on `20f_hero.png`, the **lantern & crook pierce the Pilgrim's own cape back**!
   - **Fix:**
     - Offset the crimson scarf cleanly **behind/outside** both the cowl and outer cloak curve (zero intersection!) with a softly tapered flowing curve and dark-gold edge band.
     - Tuck the upper arm pivot cleanly inside the cowl shoulder seam (no protruding red cylinder stub!).
     - Place the Pilgrim's right arm/lantern slightly wider laterally (`±0.48m` along X, forward `+0.20m`) so in **BOTH** trailing climb shots AND `20f_hero` Sanctuary shot, the brass lantern hangs cleanly in open air beside the silhouette.
     - Warm the overly stark white `hoodGeo`/`cowlGeo` slightly to **sculpted ivory-parchment (`#E5DCC8` hood / `#DCD1B9` cowl, `roughness: 0.90`)** with a subtle vertical cloth seam/pleat ridge and brushed-bronze hem trim ring around the cowl edge so it catches soft painterly shadows against bright skies!

2. **[HIGH] `portal_arch`, `7f_closeup` boot clearance & `20F` ruler landing (`src/scene/PilgrimCameraRig.tsx`, `src/scene/ThresholdArch.tsx`, `src/store/useWorldStore.ts`)**
   - **`portal_arch.png`:** Pull camera back/left slightly so the entire double-ribbed arch frames the **open Act II Ukiyo-e world (vermilion Torii + waves + Mt. Fuji)** right through the shimmering translucent veil instead of staring diagonally at the dark stone bevel & bare bookcase wall. Brighten arch travertine underside (`envMapIntensity` / soft side fill) so the inner bevel reads carved sandstone, never pitch-black.
   - **`7f_closeup.png`:** Pull camera back `~0.55m` (keeping clear stair sightline!) so the Pilgrim's **boots planted flush on the 7F tread** sit fully inside the bottom margin.
   - **`jumpToFloor(19)` (`20F`):** Ensure clicking `20F` glides to **`progressFloors = 19.0` -> `currentFloorIndex = 19` (`20F · 博尔赫斯无限巴别穹顶`)**, NOT `19F · 引力奇点`! Check `snap` condition in `PilgrimCameraRig.tsx` (`Math.abs(target - cur) < 0.04`).

### `@styles-biomes`

3. **[HIGH] Sightline framing & hero landmark craft across 5 showcase realms (`src/scene/biomes/LiteraryBiomes.tsx`, `src/scene/CosmicShaders.tsx`)**
   - Remember where the hero camera looks! On `buildFollowHeroPose(f + 0.22)`: camera sits at `angle = (0.22 * 2π) - 0.66 = +0.72 rad` (`r=6.0m`) looking forward-right/across the open atrium around `angle ≈ +1.4..+2.8 rad` (plus low below-right `y ≈ 0..+3m` inside `r=11..28m`)! Place each floor's **iconic hero landmark squarely inside that open right-side vista**:
   - **`3f_hero.png` (Tang-Song Ink-Wash Mountains):** Remove the bare floating curved black boomerang pine trunks poking out from under the stairs! Frame sweeping multi-layered **misty blue-grey shanshui mountain silhouettes** (`r=16..28m`, `y=-3..+8m`) + soft horizontal ink-scroll mist + one graceful bonsai/Chinese pine with lush horizontal cloud-tuft canopies grounded onto a dark crag right in the open lower-right vista, plus a hanging calligraphy scroll clearly readable in-frame!
   - **`5f_hero.png` (Edo Ukiyo-e Pavilion):** Remove the metallic silver-grey sheen from the wave crests (high roughness `0.96`, pure indigo-white painterly woodblock curl ribbons — zero shiny pipes!), and rotate the **hero vermilion Torii gate** + **snow-capped Mt. Fuji peak** squarely into the **open right-side vista** of both `5f_hero` AND `portal_arch`!
   - **`11f_hero.png` (Magical Realism Cloud City):** Soften overlapping pale spheres into sculpted layered sunlit apricot-gold/lavender-rose cumulus cloud terraces, and place a proud **brass-and-linen literary airship** + **warm terracotta floating colonnade arches** prominently in the open right-side sky!
   - **`15f_hero.png` (Golden Solar System Orrery):** Replace the matte pale-beige wooden cue-ball planet with a **blazing granulated golden Sun + warm volumetric corona**, and rotate **Saturn with hollow polar-UV Cassini/Encke rings** cleanly into the right-side hero vista!
   - **`19f_hero.png` (Gravitational Lens Singularity):** Currently pure black empty space on the right + 1 thin white hairline! Rotate/position the **deep-obsidian event horizon + luminous champagne-amber-indigo plasma accretion halo + subtle warped Einstein ring arcs** directly into the open right-side sightline!
   - **`20f_hero.png`:** Warm the arched window sky shader from flat pale grey to gentle **golden-hour alabaster daylight** (`#FFF6E6` -> `#E8EFF7`) with soft volumetric oculus warmth!

4. **[MEDIUM] Eliminate red handrail glint dots & deepen `7F` contrast (`src/scene/LiteraryStyleEffect.tsx`, `src/scene/CosmicLibraryScene.tsx`)**
   - On `3f_hero.png` and `5f_hero.png`, the Pilgrim lantern's grazing specular off the brass handrail still creates **one bright red-orange dot**! Raise `Bloom` `luminanceThreshold` (`>= 1.25`) with softer `intensity` (`<= 0.22`), and cap postFX input HDR peaks smoothly so brass gleams warm champagne-gold without red pinpoint artifacts.
   - Slightly deepen `7f_hero.png` shadow/midtone contrast on oak shelves & travertine risers so treads sculpt crisply in impressionist daylight.

### `@shell-world`

5. **[MEDIUM] Fix invalid Tailwind v3 opacity utilities dropping frosted HUD/ruler backing (`src/components/LiteraryRuler.tsx`, `src/components/LiteraryHUD.tsx`)**
   - **Root cause:** `bg-[#0C1119]/88` and `bg-[#FAF9F5]/92` are NOT valid Tailwind v3 default opacity keys (must be `/85`, `/90`, or arbitrary `/[0.88]`, `/[0.92]`)! Because Tailwind dropped them, `hud_default.png` and `mobile_390x844.png` rendered near-transparent panels where white text (`13F–16F`, epigraph, mobile `20F`) washed out over bright `1F` sky!
   - **Fix:** Replace with valid `/[0.86]` / `/[0.92]` (or explicit inline `rgba(...)` style!) on **every** frosted pill in `LiteraryHUD.tsx` and both desktop `LiteraryRuler` AND mobile vertical scrubber capsule (add a crisp frosted backing pill behind `20F`–`1F` so both endpoints pop sharply!).

## Representative Captures Inspected (`high` resolution)
- `3f_hero.png`, `5f_hero.png`, `7f_closeup.png`, `11f_hero.png`, `20f_hero.png` (copied to brain dir)
- Plus all remaining 11 shots: `1f_hero.png`, `7f_hero.png`, `15f_hero.png`, `19f_hero.png`, `portal_arch.png`, `1f_low.png`, `7f_low.png`, `20f_low.png`, `7f_wireframe.png`, `hud_default.png`, `mobile_390x844.png`.
