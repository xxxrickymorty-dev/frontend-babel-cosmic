# Art Direction Review — `v2_iter1`

**Branch:** `feat/babel-20f-world` (`8de2a55`)  
**Verdict:** **FAIL (MANDATORY `v2_iter1` REJECTION)** — Major P0 geometry culling, inverted Pilgrim normals, camera obstructions, landmark craft gaps, postFX artifacts, and UI legibility defects must be resolved before `v2_iter2`.

## Build, Asset & Performance Snapshot

| Metric | Value | Status |
|---|---|---|
| `npm run build` | exit `0` (`6.99s`) | PASS |
| Main JS (`index-bAe6hMWc.js`) | `228.0 KB` (Vite `233.44 kB`, gzip `71.88 kB`) | PASS |
| `public/` total size | `10.40 MB` | PASS |
| `node scripts/verify_world.mjs` | 20F / 5 Acts / 4 Portals / 7/7 Styles / 66 unique books | PASS |
| `cleanModeOverlayCount` | `0` across all 14 shots + HUD check | PASS |
| Console / Page / Failed URLs | `0` / `0` / `0` (desktop + mobile) | PASS |
| Avg FPS (14 shots) | `58.1 fps` (`1f`: `45.0`, `3f`: `43.7`, `5f`–`7f_wireframe`: `60.4–60.6`) | PASS |
| E2E Forbidden Strings (Curriculum / Pet) | `0` / `0` | PASS |
| E2E `rulerJumps["20F"]` | Still at `19F · 引力奇点` after `2.6s` | **FAIL** |
| E2E `camToggle` (`跟随旅人` -> `自由环视`) | `camToggleFound: false` (button text starts as `跟随旅人`, needs click test or clear toggle label) | WARN |
| E2E `drawerOpenedByCanvasClick` | `false` on `7f_closeup` (instanced shelves culled + interactive book off-target) | **FAIL** |
| Mobile `390x844` Overlap | `headerOverflow: false`, `scrubberOverlapsHeader: false`, `scrubberOverlapsFooter: false` | PASS |

## 6-Dimension Artistic Scorecard

| Dimension | Score (0–10) | Assessment |
|---|---:|---|
| 画风辨识度与美学高级感 | **5.2** | 7 styles are distinct, but heavy Sobel black outlines trace petals/pages/handrails, brass speculars bloom into red dots (`3f`, `5f`, `20f`), `7f` is milky/blown out, and `19f` handrails suffer harsh neon RGB fringing. |
| 提灯旅人造型与踩阶贴合度 | **4.0** | **P0**: `LatheGeometry` top-to-bottom winding flips normals inside-out on `hoodGeo` (exposing a creepy black oval face cavity through the back of the head in every shot!). Rigid mushroom cowl + cone cloak + hidden lantern + misaligned gold hem torus. |
| 建筑骨架与拱门仪式感 | **5.0** | When visible (`1f_hero`, `3f_hero`, `11f_hero`, `15f_hero`), the curved oak bookcase and travertine treads look strong. **P0**: missing `frustumCulled={false}` / `computeBoundingSphere()` on `StaticFloorModule` `InstancedMesh` hides ALL treads, dividers, balusters, brackets & books in `5f_hero`, `7f_hero`, `19f_hero`, `portal_arch`, `1f_low`, `7f_low`, `hud_default`, `mobile_390x844`! `20f_hero`, `7f_closeup`, `portal_arch`, `20f_low` framing/encroachment issues. |
| 20层文学意境与地标叙事 | **5.2** | `1F` seabed and `20F` 64-coffer dome are impressive. `3F` ink pines are flat grey stacked triangles in empty white void; `5F` Hokusai waves are hard striped tubes; `7F` hedges are floating purple/yellow balloons + dark `8F`/`9F` towers hang in `7F` sky; `11F` shows grey office towers instead of cloud arches/airship; `15F` sun is a matte beige ball above grey lunar mare; `19F` accretion halo blows out white. |
| 光影层次与性能稳态 | **7.8** | Superb `58.1 fps` avg (`60.5 fps` on 12/14 shots) and clean builds. Docked for blown-out `7f`/`19f` highlights, red specular dots on brass rails, and Pilgrim lantern occluded from the rear 3/4 view. |
| 极简文学UI与移动端适配 | **7.4** | Restrained 95%-canvas layout, crisp typography, zero mobile overlap. Docked for washed-out white text on bright `1F` `LiteraryRuler` glass (`13F–16F`), `20F` label truncation (`博尔赫斯无限巴...`), mobile scrubber polarity (`1F` badge at top while thumb sits at bottom) + pale `20F` text, and `rulerJumps["20F"]` glide speed. |
| **Average** | **5.77** | **Target `>= 9.0` by `v2_iter3`+** |

---

## Concrete Pixel-Localized Defects (Round 1 Fix Dispatch)

### `@engine-pilgrim`

1. **[P0] Disappearing bookshelves, treads, balusters & books (`ModularSpiralSpine.tsx`)**
   - **Evidence:** `5f_hero.png`, `7f_hero.png`, `19f_hero.png`, `portal_arch.png`, `1f_low.png`, `7f_low.png`, `hud_default.png`, `mobile_390x844.png` show ONLY the bare extruded oak back wall and smooth stringer ribbons, with one lonely floating `InteractiveLiteraryBook`.
   - **Root cause:** In `StaticFloorModule`, all 10 `InstancedMesh` refs (`treadsRef`, `risersRef`, `balustersRef`, `dividersRef`, `bracketsRef`, `outerStrapsRef`, `bookendsRef`, `booksRef`, `bookPagesRef`, `bookBandsRef`) populate `instanceMatrix` without setting `frustumCulled={false}` or calling `mesh.computeBoundingSphere()`! Three.js culls them whenever the origin sphere leaves the frustum.
   - **Fix:** Set `frustumCulled={false}` on all 10 `InstancedMesh` elements (and call `mesh.computeBoundingSphere()` after populating matrices). Also add a subtle warm wall-wash/shelf-depth boost so books pop richly even on `1F` and `5F`.

2. **[P0] Pilgrim hood is back-face culled inside-out + rigid salt-shaker silhouette (`LanternPilgrim.tsx`)**
   - **Evidence:** EVERY shot (`1f_hero`, `3f_hero`, `5f_hero`, `7f_hero`, `7f_closeup`, `11f_hero`, `15f_hero`, `19f_hero`, `20f_hero`, `portal_arch`, `1f_low`, `7f_low`, `hud_default`, `mobile_390x844`) shows a **black oval hole on the back of the Pilgrim's head**, a stiff glossy white mushroom dome atop a flat terracotta cone, a mismatched brass `hemTrimGeo` torus ring (`7f_wireframe.png`), and the brass lantern completely hidden behind the Pilgrim's torso.
   - **Root cause:** `hoodPts` (line 155), `outerCloakPts` (line 97), `innerTunicPts` (line 129), and `cowlPts` (line 145) run **top-to-bottom**, which gives `THREE.LatheGeometry` **inward-facing normals**! `hoodGeo` lacks `DoubleSide`, making the outer back shell invisible and revealing `faceShadowGeo` right through the skull!
   - **Fix:**
     - Reverse ALL 4 `LatheGeometry` point arrays to run **bottom-to-top** so normals face cleanly outward.
     - Refine silhouette into a graceful, sculptural *Journey*-grade draped cloak: deeper vertical pleat flutes, softly sloped draped mantle cowl (no hard horizontal shelf!), tucked dark-bronze neck scarf bridging hood to shoulders, recessed warm-charcoal shadow face (never stark flat black void), and remove/conform the floating `hemTrimGeo` torus so gold braid hugs the fluted back-swept hem vertices directly.
     - Extend the curved brass lantern arm slightly outward to the right/rear-side (`x ~ -0.44` / `+0.44`, clear of the cloak edge) so the **warm glowing gimbal lantern clearly silhouettes next to the Pilgrim** in every hero shot!
     - Sculpt boots slightly slimmer/refined (`ExtrudeGeometry` chamfered silhouette) so `1f_low` and `7f_low` look museum-grade.

3. **[P0] Hero camera obstructions & `20F` arch/baluster encroachment (`PilgrimCameraRig.tsx`, `ThresholdArch.tsx`, `ModularSpiralSpine.tsx`)**
   - **`7f_closeup.png`:** A brass baluster cuts vertically straight down the center of the Pilgrim's chest, and the bottom edge clips the boots! Re-angle `7f_closeup` cleanly from an open 3/4 stair landing perspective showing head-to-boots planted on 7F treads, glowing lantern, and rich oak books behind.
   - **`20f_hero.png`:** A thick horizontal brass handrail slices straight across the middle of the frame, blocking the central lectern & pedestals, and the Pilgrim is squeezed into the bottom-right corner behind the arch pier! Move `20f_hero` *inside* the Sanctuary inner circle looking cleanly past the Pilgrim (left/center-left 1/3) toward the open-codex lectern, 64 coffers, and luminous oculus.
   - **`portal_arch.png`:** Instead of framing the vibrant Ukiyo-e world (vermilion Torii + waves + Mt. Fuji) through the portal veil, the camera stares straight into a bare curved bookcase wall. Adjust `portal_arch` slightly lower/more open-azimuth so the luminous Act Portal veil frames the upcoming Act II world (`5F`), and enrich `PORTAL_VEIL_FRAG` with stronger jewel-toned translucent Fresnel glow (vermilion/indigo/gold shimmer, visible yet airy).
   - **`20f_low.png`:** Check the `floorIdx === 19` `ThresholdArch` encroachment inside the 20F Sanctuary dome and verify `topCapRef` balusters don't dangle inside the dome. (Also make `pilgrimTelemetry` glide faster for long ruler jumps so `1F -> 20F` settles within `<= 1.6s`!)

### `@styles-biomes`

4. **[P1] Crude geometric stand-ins & inter-floor bleed in hero literary worlds (`src/scene/biomes/LiteraryBiomes.tsx`)**
   - **`3f_hero.png` (Tang-Song Ink-Wash Mountains):** The "ink pines" are literally 2–3 stacked flat grey cone triangles on sticks floating in a white void, next to a blank white scroll rectangle. Replace with multi-layered sweeping misty **ink-wash shanshui mountain ranges** (curved silhouettes with vertical gradient fog wash), calligraphic textured hanging scrolls (`printedPageAlbedo`/ink canvas brush strokes), atmospheric scroll-mist planes, and delicate multi-tier organic pine silhouettes!
   - **`5f_hero.png` (Edo Ukiyo-e Pavilion):** Hokusai waves read as stiff black-and-blue striped extruded tubes with beige triangles poking through; Torii gate is cut off at far right. Rebuild waves as sweeping layered painterly **curved crest planes with foamy stylized curl caps**, position a proud hero **vermilion lacquered Torii gate** + distant **snow-capped Mt. Fuji silhouette** clearly visible in the `5f_hero` / `portal_arch` right-side vista, and soften sakura petal shading.
   - **`7f_hero.png` / `7f_low.png` / `7f_closeup.png` (Impressionist Garden):** Flower hedges look like floating purple/yellow spiky balloons with no soil/planters, cypresses read as floating green strips, and **dark `8F`/`9F` towers hang straight down in the `7F` sky**! Ground all hedges on curved travertine planter beds / grassy meadow banks with tapered stems, deepen cypress painterly brushwork, and tighten `CulledFloor` visibility (e.g., `range = 0` or hide opaque upper towers when below `8F`/`9F` so neighboring dark skyscrapers NEVER hang floating over sunlit gardens or `15F` orrery!).
   - **`11f_hero.png` (Magical Realism Cloud City):** Grey skyscrapers with yellow square windows peek through white blob clouds. Hide `9F`/`12F` grey towers while on `11F`, bring **terracotta/gold floating arches**, **warm sunlit cumulus terraces**, and the **brass-and-linen literary airship** squarely into the `11f_hero` right-side framing with larger golden paper butterflies!
   - **`15f_hero.png` (Solar System Orrery):** The sun/planet on the right looks like a matte beige billiard ball sitting above `14F`'s grey lunar crater slab. Hide `14F` lunar slab when on `15F`, replace with deep velvet starfield, frame the **blazing granulated golden Sun + corona**, **mechanical brass gimbal orrery**, and **hollow Cassini/Encke Saturn rings** cleanly!
   - **`19f_hero.png` (Gravitational Lens Singularity):** Accretion halo is a blown-out flat white ribbon. Give it a sculptural deep-obsidian event horizon core, champagne-amber-indigo plasma gradient, and crisp subtle warped Einstein ring arcs.
   - **`20f_low.png` (20F Sanctuary):** Inspect those dangling brass rods with cone shades hanging mid-air above the pedestals (`instBalShoesRef` / dome chandelier / railing) — ground or remove floating cones completely!

5. **[P1] PostFX outline noise, red specular dots & blown-out highlights (`src/scene/LiteraryStyleEffect.tsx`)**
   - **`1f_hero`, `3f_hero`, `5f_hero`, `portal_arch`:** Raise Sobel threshold slightly (`smoothstep(0.16, 0.42, edge)`) and dampen ink outline opacity (`0.42–0.58`) so floating sakura petals, parchment pages, and shelf slats don't get heavy cartoonish black borders.
   - **`3f_hero`, `5f_hero`, `20f_hero`:** Eliminate the **bright red/orange bloom-like dot artifacts** appearing along specular edges of the brass handrails (clamp HDR peak luminance before style quantization / check `Bloom` threshold + `ToneMapping` interaction).
   - **`7f_hero`:** Deepen impressionist shadow/midtone contrast & reduce sky/travertine whiteout so stair treads and oak grain stay crisply sculpted instead of milky white soup.
   - **`19f_hero`:** Cut RGB chromatic prism dispersion dramatically (`0.35x` current strength) so handrails stay refined cinema-grade brass instead of glitchy neon green/magenta stripes!

### `@shell-world`

6. **[P2] HUD contrast, ruler truncation, mobile scrubber polarity & E2E polish (`src/components/LiteraryRuler.tsx`, `src/components/LiteraryHUD.tsx`)**
   - **`hud_default.png`:** On bright light realms (`1F`, `3F`, `7F`, `11F`, `20F`), right-edge `LiteraryRuler` renders white text (`13F 阿拉伯星盘台`, `14F 凡尔纳月面`, `16F 银河星尘带`) over semi-transparent grey glass against bright sky — very low contrast! Use a higher-opacity frosted surface (`bg-[#0F141D]/86` or crisp light-mode `bg-[#FAF9F5]/92` with dark charcoal text `#18181B` matching `isLight`), widen slightly or shorten `20F` title to `博尔赫斯穹顶` (zero `...` truncation!).
   - **`mobile_390x844.png`:** Mobile vertical scrubber has `1F` badge sitting at the **TOP** while the red dot thumb sits near the **BOTTOM** (inverted polarity vs reading expectation!), and the bottom `20F` label is faint pale grey on pale grey! Put the **active floor badge tracking beside the thumb** OR put `20F` at top / `1F` at bottom clearly in crisp high-contrast ink. Also increase bottom epigraph strip backdrop opacity (`bg-[#0F141D]/80` dark / `bg-[#FAF9F5]/92` light) for crisp contrast over sunlit realms.
   - **`LiteraryHUD.tsx`:** Keep `自由环视` / `跟随旅人` toggle crystal-clear (and ensure `aria-pressed` + stable `data-testid="camera-mode-toggle"` so automated E2E can reliably toggle both directions!).

## Representative Captures Inspected (`high` resolution)
- `3f_hero.png`, `5f_hero.png`, `7f_closeup.png`, `11f_hero.png`, `portal_arch.png` (copied to brain dir)
- Plus all remaining 11 shots: `1f_hero.png`, `7f_hero.png`, `15f_hero.png`, `19f_hero.png`, `20f_hero.png`, `1f_low.png`, `7f_low.png`, `20f_low.png`, `7f_wireframe.png`, `hud_default.png`, `mobile_390x844.png`.
