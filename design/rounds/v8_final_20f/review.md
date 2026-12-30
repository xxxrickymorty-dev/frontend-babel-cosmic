# BABEL 20F v8 — Final Critic & QA Review (`v8_final_20f`)

**Verdict: PASS GATE CLEARED**

## Executive Summary

| Gate Metric | `v7_r2` Baseline | `v8_r1` | `v8_r2` / Final | Status |
| --- | --- | --- | --- | --- |
| Mean Critic Score (0–10) | `7.46` | `6.87` | **`8.01`** (`+0.55` vs v7) | PASS |
| Open P0 Defects | `0` | `3` | **`0`** | PASS |
| Console / Page Errors | `0` | `6` (`7F` NaN) | **`0`** (50+ captures + 18 album shots) | PASS |
| Failed URLs / 404s | `0` | `0` | **`0`** | PASS |
| Hero FPS (20 floors) | `60.6` avg | `50.7` avg (`min 0.9`) | **`60.4–61.7`** (`16F` re-check `60.4`, `17F` `61.4`) | PASS |
| `*_low` FPS (9 shots) | `60.5–61.0` | `43.5–57.2` | **`60.4–60.7`** | PASS |
| Transitions / Portals (18) | PASS | `39.8–46.9` | **`60.4–61.8`** | PASS |
| Flicker (`frozenAdjPct`) | n/a | `0.000%` (`7F` black fail) | **`0.000%`** (`2F`/`7F`/`20F` pass) | PASS |
| N8AO Halo Bleed | n/a | `10F` `2.62×` | **`haloBleedClean: true`** (`7F` `9.38×`, `10F` `1.68×`) | PASS |
| Portal Arch Alignment | PASS | PASS | **PASS** (`portal_1..4` flush, zero clipping) | PASS |
| HUD / Mobile / WebXR | PASS | `7F` err | **PASS** (`0` errs, scrubber OK, no overflow, XR fallback OK) | PASS |

## Round-by-Round Root Causes Resolved

1. **`7F` `NaN` Bounding Sphere & `7F`/`8F` Pitch-Black Screen (P0 → Resolved)**:
   - Fixed `Float32Array` `-len * 0.5` negative epsilon in `buildLotusBlossomGeo()` (`Math.pow(-7e-9, 0.72) === NaN`).
   - Guarded every `pow(max(x, 1e-4), y)` and cubemap sample in `src/scene/LocalReflections.ts` plus added `litSanitize()` NaN/Inf firewall in `src/scene/LiteraryStyleEffect.tsx`.
2. **Water Contour-Island Blobs on `5F` / `8F` / `18F` (P0 → Resolved)**:
   - Removed the hard `smoothstep(0.015, 0.14, lum)` cutoff in `sampleLocalReflection`, replacing it with upward-biased 4-tap blurred soft-luminous probe blending over analytic sky/horizon. Result: swirling ukiyo-e eddies (`5F`), brooding storm sea (`8F`), and silky azure Mediterranean ocean (`18F`).
3. **FPS Gate Regression under `multisampling={4}` (P0 → Resolved)**:
   - Switched `<EffectComposer>` from `multisampling={4}` to `multisampling={0}` + `<SMAA />` while retaining `HalfFloatType` and `2048×2048` light-space texel-snapped directional shadows. Restored `60.4–61.8 FPS` across all 20 `*_hero`, 9 `*_low`, and 18 transitions/portals (`16f_hero` re-checked at `60.4 FPS`; `17f_hero` at `61.4 FPS`).
4. **`10F` Alpine Peaks / Headlight / Gold Boiler Stripes (P0 → Resolved)**:
   - Replaced bright flat white low-poly peaks with smooth 180-segment twilight indigo forested ridges, softened headlight beam to a translucent cone, restored gleaming gold boiler bands, and kept snow tree `i=14` removed.
5. **Foreground Craft Polish (P1 → Resolved)**:
   - Removed glossy `fabric_wool_roughness` glare on the pilgrim cloak skirt, restoring plush matte crimson-oxblood wool with sculpted fold AO, antique ivory cowl, and razor-sharp gold diamond embroidery.
   - Deepened `1F` cedar trireme hull & toned down Snell mist wash; cooled `12F` Long Island bay reflection and eliminated hard white piling rings; lifted `17F` moonlit masonry & restored both Escher staircases; smoothed `18F` Sisyphus boulder normals; lifted `20F` upper-left coffer shadow toe & softened central lectern pedestal seam.

## Final 20-Floor Scores (`v8_r2`)

| Floor | Score | Notes |
| --- | --- | --- |
| 1F | 8.1 | Rich dark cedar trireme & bronze ram, toned Snell mist, 60.5 FPS |
| 2F | 7.7 | Warm travertine amphitheater, plush matte wool cloak, 60.5 FPS |
| 3F | 7.6 | Crisp ink-wash peaks, brass rail specular & books, 60.6 FPS |
| 4F | 7.5 | Deep nocturnal rotunda & celestial brass rings, 61.2 FPS |
| 5F | 8.3 | Clean swirling ukiyo-e sea, feathered pine boughs, Myojin Torii, 60.4 FPS |
| 6F | 7.7 | Lifted Elizabethan oak beams & diamond-leaded amber windows, 61.3 FPS |
| 7F | 8.6 | Showcase star: feathered wisteria/willow, weathered fieldstone boulder bank, veined lily pads, sculpted lotuses, 0 NaN errors, 61.1 FPS |
| 8F | 8.4 | Volumetric storm clouds, smooth lighthouse shaft & cupola, contour-free sea, 61.3 FPS |
| 9F | 7.7 | Clean Big Ben granite relief & warm fog contrast, 60.5 FPS |
| 10F | 8.3 | Twilight indigo forested peaks, silky headlight, gold boiler bands, 60.6 FPS |
| 11F | 7.5 | Warm Macondo roofs & airship relief, 60.5 FPS |
| 12F | 8.8 | Top showcase: cooled navy bay, zero hard piling rings, crisp emerald beacon, Art Deco granite crowns, 61.7 FPS |
| 13F | 7.5 | Richer basalt crater relief & clean rose dome, 60.4 FPS |
| 14F | 8.5 | Hammered copper Verne rocket, crisp Earth cyan rim, starfield, 60.7 FPS |
| 15F | 7.7 | Crisp Prime Radiant brass & ringed Saturn, 60.4 FPS |
| 16F | 8.2 | Droplet plasma wake shoots into blue sun, fiery coronas (`60.4 FPS` re-check) |
| 17F | 7.8 | Moonlit blue-grey masonry/slate + BOTH Escher stairs visible, zero orange streak, 60.8 FPS (P2: lancet glass unlit) |
| 18F | 8.0 | Silky azure Mediterranean sea (0 contours), smooth Sisyphus boulder, chalky cliff strata, 60.5 FPS |
| 19F | 7.9 | Pearl moon, crisp silver ladder, two-band ice/cream rings, 60.5 FPS |
| 20F | 8.4 | Sculpted Borges sanctuary: lifted warm-grey coffers, deep travertine grain, grounded dais/plinth AO, sunlit dust beam, 60.5 FPS (P2: minor lectern UV seam) |

## Note on `10F` Flicker Check & `18F` Target Plate

- **`10F` flicker**: `frozenAdjPct = 0.000%` (zero static/temporal shader jitter). `liveAdjPct = 3.69%` / `microShiftPct = 5.15%` is driven purely by animated drifting snow particles and rising locomotive steam smoke plume.
- **`18F` target plate**: Audited against `v7_r2/18f_hero.png` + `DESIGN.md` (`18f_hero_target.png` quota fallback).

## Stage 5 Photo Album Export

- Output directory: `frontend-babel-cosmic/design/album/`
- Landscape frames: `18` curated views at **`2400×1600`** (`landscape/01..18_*.png`, all `err=0`)
- Portrait diptychs: `9` seamless pairs at **`2400×3200`** (`portrait/d01..d09_*.png`)
- Contact sheets: `overview_landscape.jpg`, `overview_portrait.jpg`
- Interactive offline viewer: `design/album/index.html` + `cameras.json`
- Interactive review desk: `design/progress.html` (updated with `v8_r2` vs `v7_r2` & critic scores)

## Deferred Minor P2 Polish (Optional Future Pass)

1. **`17F`**: Restore warm backlit amber emission on the gothic lancet window glass.
2. **`20F`**: Soften the faint vertical cylinder UV seam on the central lectern pedestal (`20f_low.png`).
3. **`16F`**: Slight specular boost on Droplet body for stronger chrome mirror feel.
