# BABEL · 20F — Final v7 Adversarial Critic & Verification Report (`v7_final_20f`)

> **Verdict:** **PASS GATE CLEARED** (`v7_r2` on branch `feat/babel-20f-world`)  
> **Build & World Verification:** `npm run build` (`tsc --noEmit && vite build`) PASS · `node scripts/verify_world.mjs` PASS (`20F`, `5 Acts`, `4 Portals`, `7/7 artStyles`, `60/60 unique books`)  
> **Runtime Telemetry:** `0` console errors · `0` page errors · `0` failed URLs (`404`) · `0` clean-mode overlays · **60.4–61.5 FPS (avg 60.6 FPS)** across all 20 `*_hero` shots, **60.5–61.0 FPS** across all 9 `*_low` shots, and **60.6–61.9 FPS** across all four 1080p audit crops.  
> **Visual Gallery:** `design/progress.html` (synced with `v7_r2` + `critic_scores.json` + `v6_baseline` + `design/target_plates/20f/`)

---

## 1. Release Gate Summary

| Check | `v6_final_20f` | `v7_r1` | `v7_r2` (Final) | Gate |
| :--- | :---: | :---: | :---: | :---: |
| `npm run build` (`tsc` + `vite`) | PASS | PASS | **PASS** | PASS |
| `verify_world.mjs` | PASS | PASS | **PASS** | PASS |
| Console / Page / 404 Errors | 0 / 0 / 0 | 0 / 0 / 0 | **0 / 0 / 0** | PASS |
| Hero Avg FPS (20 floors) | 60.0 (`14F=51.8`) | 45.2 (regression) | **60.6 (`14F=60.6`)** | **>= 55** |
| Low Grounding Avg FPS (9 shots) | — | 44.9 | **60.7** | **>= 55** |
| 1080p Audit Crops FPS (4 shots) | — | 45.0 | **61.0** | **>= 55** |
| HUD / Debug / Clean Overlays | — | PASS | **PASS (`0` overlays)** | PASS |
| Mobile `390x844` (scrubber / overflow) | — | PASS | **PASS (`True / False`)** | PASS |
| WebXR Desktop Fallback (`?cam=1f_hero`) | — | PASS | **PASS (`vrBtn/fallback/alive`)** | PASS |
| Open P0 Defects (all 20F + Portals) | 7 (Act II) | 7 + FPS | **0** | **0 P0** |
| Mean Critic Score (0–10) | ~6.0 | 6.66 | **7.46** | **>= 7.0 avg** |

> [!NOTE]
> **Transition Check Telemetry:** During `capture_shots.py --transition-check`, `portal_1..4_before/after` ran at `57.3–61.4 FPS` (except `portal_2_before = 39.5`), while dual-biome mid/late blend captures (`3f_late..19f_late`) dipped transiently to `35.4–50.6 FPS` during the shorter `2200ms` settle / `700ms` sampling window on initial dual-floor shader mount. Zero console/404 errors occurred on any transition or portal frame.

---

## 2. All 20 Floors — Honest Critic Score Table (`v7_r1` → `v7_r2`)

| Floor | Author / Biome | Style | `v7_r1` | `v7_r2` | `v7_r2` FPS | P0 | P1 | Key Outcome / Remaining Polish |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **1F** | Homer · Aegean Sea | `ink_blueprint` | 6.5 | **7.4** | 60.7 | 0 | 1 | Floating stone beam in `1f_low` fixed (`Doric` cap). P1: trireme hull slightly pale vs bow mist. |
| **2F** | Sophocles · Theater | `ink_blueprint` | 7.0 | **7.2** | 60.9 | 0 | 0 | Clean classical amphitheater baseline. |
| **3F** | Li Bai · Shu Peaks | `ink_blueprint` | 7.0 | **7.2** | 61.5 | 0 | 1 | Clean ink wash peaks; minor overlapping cranes. |
| **4F** | Dante · Celestial Sphere | `ink_blueprint` | 7.0 | **7.2** | 60.5 | 0 | 0 | Crisp brass rings & dark rotunda. |
| **5F** | Basho · Ukiyo-e | `ukiyoe` | 6.8 | **7.8** | 60.7 | 0 | 0 | **Woodblock postcard:** upturned Myojin Torii clear of bridge, gold halo gone, crisp white ripples. |
| **6F** | Shakespeare · Globe | `impressionist` | 6.5 | **7.3** | 60.5 | 0 | 1 | Tudor velvet banner/pennant, painted blue zodiac ceiling, warm floor lifted. |
| **7F** | Proust · Giverny | `impressionist` | 6.2 | **7.6** | 60.6 | 0 | 1 | Beige pond disc 100% gone; dense cascading lavender wisteria curtains & veined lily pads. P1: far hedge top stepped. |
| **8F** | Hugo · Storm Cape | `impressionist` | 6.8 | **7.7** | 60.7 | 0 | 0 | Stripes gone, Forma lantern cupola, continuous smoke ribbon, zero stray roof, brooding storm clouds. |
| **9F** | Dickens · London Fog | `bauhaus_halftone` | 7.0 | **7.5** | 60.5 | 0 | 0 | Halftone stipple cleanly removed from dark fog sky. |
| **10F** | Tolstoy · Winter Rail | `bauhaus_halftone` | 7.2 | **7.6** | 60.4 | 0 | 2 | Clean halftone-free headlight cone & silky red cloak; great locomotive GLB. P1: boiler still dark; snow-tree tip behind rail. |
| **11F** | Marquez · Macondo | `bauhaus_halftone` | 6.2 | **7.1** | 60.5 | 0 | 0 | Floating right palm trunk removed; warm airship & butterflies. |
| **12F** | Fitzgerald · Green Light | `bauhaus_halftone` | 7.6 | **8.0** | 60.5 | 0 | 1 | **Showcase:** emerald mullioned beacon, Art Deco crowns, calmer bay water. P1: hard-edged piling foam rings. |
| **13F** | Saint-Exupery · B-612 | `cinematic_pbr` | 7.0 | **7.2** | 60.7 | 0 | 1 | Clean domed rose & velvet cosmos; subtle companion crater shading. |
| **14F** | Jules Verne · Moon | `cinematic_pbr` | 7.8 | **8.2** | 60.6 | 0 | 0 | **Showcase star:** copper Verne rocket clears rail, rim-lit basalt observatory, Earth glow (`+8.8 FPS` vs `v6`). |
| **15F** | Asimov · Foundation | `cinematic_pbr` | 7.2 | **7.5** | 60.4 | 0 | 0 | Crisp Prime Radiant lattice & ringed Saturn. |
| **16F** | Liu Cixin · Three-Body | `cinematic_pbr` | 7.4 | **7.8** | 60.7 | 0 | 1 | Fiery layered coronas, mirror Droplet, raised red sun. P1: wake tucked behind body at hero angle. |
| **17F** | Kafka · Castle | `cubist_prism` | 5.5 | **7.0** | 60.6 | 0 | 1 | Diagonal blue streak eliminated, moonlit slate roofs, grounded masonry turrets, warm lancet tip visible. P1: lift keep slightly further. |
| **18F** | Camus · Noon Cliff | `cubist_prism` | 5.0 | **7.0** | 60.7 | 0 | 1 | Polka-dot sea & zebra cliff 100% eliminated; soft chalky strata & azure glints. P1: boulder needs smooth vertex normals. |
| **19F** | Calvino · Cosmicomics | `cubist_prism` | 7.0 | **7.7** | 60.6 | 0 | 0 | Pearl moon, silver ladder, upgraded two-band translucent planetary rings. |
| **20F** | Borges · Sanctuary | `pure_sanctuary` | 6.0 | **6.8** | 60.6 | 0 | 1 | Clean luminous white rotunda, zero blowouts. P1: diagonal skylight pools & coffer contrast gentler than target plate. |

---

## 3. Forma `.glb` Hero Asset Integration (10/10 Wired & Verified)

All 10 watertight assets exported to `public/models/20f/` (32–158 KB each, 723 KB combined, `WT=ok NM=0`) with lazy act/floor preloading:
- `1f_trireme_hull.glb` (37 KB) · `5f_myojin_torii.glb` (35 KB) · `8f_lighthouse_lantern.glb` (119 KB) · `portal_arch_relief.glb` (44 KB, cleanly framing bronze archivolt on all 4 Act Portals)
- `10f_locomotive.glb` (158 KB) · `12f_artdeco_crown.glb` (65 KB) · `12f_green_lantern.glb` (121 KB)
- `14f_verne_rocket.glb` (68 KB) · `17f_gothic_tower.glb` (69 KB) · `17f_escher_stair.glb` (32 KB)

---

## 4. Target Plates Status (`design/target_plates/20f/`)

- **20 / 21 target plates generated & wired** into `design/progress.html` and `design/target_plates/PROMPTS.md` (`1f..17f`, `19f..20f`, plus `7f_closeup_target.png`).
- **Quota fallback:** `18f_hero_target.png` hit `429 RESOURCE_EXHAUSTED` during Phase 1 generation; retries were halted cleanly per quota policy. `18F` audited against `v6_final_20f/18f_hero.png` + `DESIGN.md` Mediterranean noon cliff/lighthouse specification.

---

## 5. Key Future Polish Backlog (Optional P1/P2 — Non-Blocking)

1. **`18F`**: Apply smooth vertex normals (`computeVertexNormals()`, `flatShading: false`) to the Sisyphus boulder in `Act5InfiniteBiomes.tsx` so sunlit faces blend organically.
2. **`20F`**: Deepen diagonal warm skylight pools and coffered dome shadow steps in `Floor20BorgesSanctuary` to move closer to `20f_hero_target.png`.
3. **`17F`**: Raise `gothicTower17f` an additional `+1.2–1.6m` so full arched warm lancet windows sit cleanly above the oak bookcase rail.
4. **`12F`**: Soften alpha feathering on the 4 pier piling foam rings (`12f_hero` bottom-right).
5. **`10F`**: Lift locomotive boiler/tender charcoal iron albedo slightly more and clear the small snow-tree tip peeking directly behind the bookcase rail.
6. **`7F`**: Soften the slightly stepped top silhouette of the distant background wisteria hedge cards.
7. **`18f_hero_target.png`**: Generate after image quota reset to complete `21/21` target plates.
