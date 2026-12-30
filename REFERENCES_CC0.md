# CC0 Asset References (`frontend-babel-cosmic`)

All external scan channels and HDR environment maps used by the BABEL 20F Cosmic Library are **CC0 1.0 Public Domain** (sourced from [Poly Haven](https://polyhaven.com/) via `scripts/fetch_cc0_scans.py`).

Design principle (**channel-only CC0**): scans contribute physical micro-normal relief and roughness variation while preserving BABEL's curated literary color palettes.

## Poly Haven PBR Scans (`public/textures/scans/`)

| Local Prefix | Poly Haven Asset | Source URL | Author(s) | License | Channels & Resolution | Primary Use |
| --- | --- | --- | --- | --- | --- | --- |
| `concrete_wall_*` | `concrete_wall_009` | <https://polyhaven.com/a/concrete_wall_009> | Charlotte Baglioni | CC0 1.0 | `Diffuse`, `nor_gl`, `Rough` (1024 px WebP) | 8F lighthouse masonry, 14F observatory drum, 17F Gothic keep/slate, 18F limestone cliff |
| `granite_tile_*` | `granite_tile_03` | <https://polyhaven.com/a/granite_tile_03> | Charlotte Baglioni | CC0 1.0 | `Diffuse`, `nor_gl`, `Rough` (1024 px WebP) | 12F Art Deco setback limestone, 20F Sanctuary stone grain, `travertine_normal.webp` repair |
| `leafy_grass_*` | `leafy_grass` | <https://polyhaven.com/a/leafy_grass> | Charlotte Baglioni | CC0 1.0 | `Diffuse`, `nor_gl` (1024 px WebP) | 7F Giverny meadow ground micro-relief |
| `lunar_gravel_*` | `asphalt_floor` | <https://polyhaven.com/a/asphalt_floor> | eye-candy.xyz | CC0 1.0 | `Diffuse`, `nor_gl`, `Rough` (1024 px WebP) | 14F Jules Verne lunar regolith gravel relief |
| `fabric_wool_*` | `wool_boucle` | <https://polyhaven.com/a/wool_boucle> | colormass, Rico Cilliers | CC0 1.0 | `nor_gl`, `Rough` (512 px WebP) | Lantern Pilgrim crimson cloak & ivory shoulder cape woven-wool tactility |
| `metal_wear_*` | `rusty_metal_02` | <https://polyhaven.com/a/rusty_metal_02> | Rob Tuytel | CC0 1.0 | `nor_gl`, `Rough` (512 px WebP) | 10F steam locomotive boiler, 14F Verne rocket riveted metal, 8F lantern iron/copper |

## HDRI Environment (`public/hdri/`)

| Local File | Poly Haven Asset | Source URL | Author(s) | License | Resolution / Size | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `puresky_2k.hdr` | `table_mountain_1_puresky` | <https://polyhaven.com/a/table_mountain_1_puresky> | Greg Zaal, Jarod Guest | CC0 1.0 | 1K `.hdr` (~1.32 MB) | Chosen to keep initial HDRI load well under 3 MB while delivering crisp pure-sky IBL (falls back to `studio_skylight.hdr` if unavailable) |

## Derived & Repo-Generated Maps

| Local File(s) | Origin | License | Notes |
| --- | --- | --- | --- |
| `public/textures/travertine_normal.webp` | Repaired via `scripts/fetch_cc0_scans.py` | CC0 1.0 | Replaced flat 1.9 KB normal map with 1024 px OpenGL normal blending existing `travertine_albedo.webp` bedding pores + real CC0 `granite_tile_03` `nor_gl` mineral tooth |
| `public/textures/botanical/wisteria_cluster.webp` | Generated via `scripts/fetch_cc0_scans.py` | CC0 1.0 | 512×1024 RGBA, RGB edge-bled, feathered alpha ramp for hardware `alphaToCoverage: true` |
| `public/textures/botanical/willow_frond.webp` | Generated via `scripts/fetch_cc0_scans.py` | CC0 1.0 | 512×1024 RGBA, curved lanceolate ribbons, RGB edge-bled for `alphaToCoverage: true` |
| `public/textures/botanical/lily_pad_veined.webp` | Generated via `scripts/fetch_cc0_scans.py` | CC0 1.0 | 512×512 RGBA, veined Nymphaea pad with V-notch sinus & bronze rim blush |
| `public/textures/botanical/ukiyoe_pine_bough.webp` | Generated via `scripts/fetch_cc0_scans.py` | CC0 1.0 | 1024×512 RGBA, spline-tapered black pine bough with layered needle fans |

## 3DAssets.dev CC0 1.0 Models (`public/models/cc0/`)

All 26 models below are **CC0 1.0 Universal** (Public Domain) fetched from [3DAssets.dev](https://3dassets.dev/) via `scripts/fetch_cc0_models.py` (`POST https://3dassets.dev/mcp` -> direct `cdn.3dassets.dev` `.glb`).

| Local File | Slug / Source URL | Title | Size | Tris | World BBox (m) |
| --- | --- | --- | ---: | ---: | --- |
| `willow_mature.glb` | [`temperate-forest-ecology-white-willow-mature-7dfd213b`](https://3dassets.dev/assets/temperate-forest-ecology-white-willow-mature-7dfd213b) | Mature white willow | 107.9 KB | 2,265 | 9.19 × 12.90 × 9.59 |
| `willow_dense.glb` | [`dense-temperate-forest-flora-willow-mature-0548d882`](https://3dassets.dev/assets/dense-temperate-forest-flora-willow-mature-0548d882) | Willow Mature | 50.2 KB | 1,197 | 7.92 × 12.40 × 6.51 |
| `cherry_blossom.glb` | [`temperate-forest-ecology-wild-cherry-in-blossom-983af861`](https://3dassets.dev/assets/temperate-forest-ecology-wild-cherry-in-blossom-983af861) | Wild cherry in blossom | 142.1 KB | 2,976 | 6.66 × 15.78 × 6.46 |
| `scots_pine.glb` | [`temperate-forest-ecology-scots-pine-mature-818bd1b5`](https://3dassets.dev/assets/temperate-forest-ecology-scots-pine-mature-818bd1b5) | Mature Scots pine | 98.4 KB | 2,062 | 11.42 × 19.41 × 11.90 |
| `alpine_spruce.glb` | [`alpine-and-arctic-biomes-alpine-spruce-573fdddd`](https://3dassets.dev/assets/alpine-and-arctic-biomes-alpine-spruce-573fdddd) | Mature alpine spruce | 393.3 KB | 6,548 | 8.59 × 20.46 × 8.75 |
| `snow_spruce.glb` | [`alpine-and-arctic-biomes-snow-laden-spruce-c5a1a02a`](https://3dassets.dev/assets/alpine-and-arctic-biomes-snow-laden-spruce-c5a1a02a) | Snow-laden spruce | 511.3 KB | 8,508 | 5.71 × 13.02 × 5.18 |
| `snow_boulder.glb` | [`alpine-and-arctic-biomes-snow-boulder-8a2d3ed9`](https://3dassets.dev/assets/alpine-and-arctic-biomes-snow-boulder-8a2d3ed9) | Snow-covered boulder | 85.8 KB | 1,792 | 2.11 × 1.52 × 1.73 |
| `dwarf_pine.glb` | [`alpine-and-arctic-biomes-dwarf-mountain-pine-a9bf34c9`](https://3dassets.dev/assets/alpine-and-arctic-biomes-dwarf-mountain-pine-a9bf34c9) | Dwarf mountain pine | 70.7 KB | 1,470 | 3.19 × 3.27 × 3.13 |
| `palm_tall.glb` | [`tropical-island-ecology-coconut-palm-tall-7b181376`](https://3dassets.dev/assets/tropical-island-ecology-coconut-palm-tall-7b181376) | Tall coconut palm | 208.9 KB | 4,244 | 5.99 × 8.59 × 5.93 |
| `palm_young.glb` | [`tropical-island-ecology-coconut-palm-young-20e8a037`](https://3dassets.dev/assets/tropical-island-ecology-coconut-palm-young-20e8a037) | Young coconut palm | 208.9 KB | 4,244 | 1.95 × 2.79 × 1.93 |
| `lily_pads_3d.glb` | [`quiet-lake-fishing-lily-pads-b998ba2d`](https://3dassets.dev/assets/quiet-lake-fishing-lily-pads-b998ba2d) | Lily Pads and Blossom | 43.1 KB | 868 | 0.98 × 0.09 × 0.75 |
| `cliff_face.glb` | [`lighthouse-and-rocky-coast-cliff-face-module-7c597253`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-cliff-face-module-7c597253) | Cliff Face Module | 21.9 KB | 432 | 6.01 × 4.73 × 1.59 |
| `cliff_top_grass.glb` | [`lighthouse-and-rocky-coast-cliff-top-grass-module-05e7110d`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-cliff-top-grass-module-05e7110d) | Cliff Top Grass Module | 34.5 KB | 700 | 6.00 × 2.22 × 6.00 |
| `cliff_eroded.glb` | [`bellroot-fen-floodward-marches-seasonal-flood-scar-cli-70cf6c5a`](https://3dassets.dev/assets/bellroot-fen-floodward-marches-seasonal-flood-scar-cli-70cf6c5a) | Seasonal Flood Scar Cliff | 236.1 KB | 3,940 | 4.15 × 2.50 × 2.17 |
| `coast_boulder.glb` | [`lighthouse-and-rocky-coast-boulder-small-528ea98b`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-boulder-small-528ea98b) | Boulder Small | 6.3 KB | 112 | 0.66 × 0.70 × 0.64 |
| `keepers_cottage.glb` | [`lighthouse-and-rocky-coast-keepers-cottage-849682a8`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-keepers-cottage-849682a8) | Keeper's Cottage | 36.7 KB | 656 | 7.58 × 4.76 × 7.21 |
| `keepers_outbuilding.glb` | [`lighthouse-and-rocky-coast-keepers-outbuilding-642d212f`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-keepers-outbuilding-642d212f) | Keeper's Outbuilding | 13.2 KB | 164 | 4.40 × 3.19 × 3.38 |
| `coast_garden_wall.glb` | [`lighthouse-and-rocky-coast-garden-wall-module-d55de559`](https://3dassets.dev/assets/lighthouse-and-rocky-coast-garden-wall-module-d55de559) | Garden Wall Module | 23.1 KB | 456 | 3.19 × 1.04 × 0.60 |
| `japan_arched_bridge.glb` | [`feudal-japan-castle-town-arched-garden-bridge-4e4fd5f3`](https://3dassets.dev/assets/feudal-japan-castle-town-arched-garden-bridge-4e4fd5f3) | Arched Garden Bridge | 32.5 KB | 656 | 1.48 × 1.55 × 4.36 |
| `china_pavilion.glb` | [`imperial-china-palace-and-garden-water-pavilion-477e41ba`](https://3dassets.dev/assets/imperial-china-palace-and-garden-water-pavilion-477e41ba) | Water Pavilion | 126.3 KB | 4,388 | 6.60 × 7.70 × 6.60 |
| `china_stone_bridge.glb` | [`imperial-china-palace-and-garden-arched-stone-bridge-f54cac4b`](https://3dassets.dev/assets/imperial-china-palace-and-garden-arched-stone-bridge-f54cac4b) | Arched Stone Bridge | 44.3 KB | 1,728 | 8.40 × 3.86 × 3.00 |
| `colonial_building.glb` | [`pirate-port-and-tall-ships-colonial-shuttered-wall-b82e360f`](https://3dassets.dev/assets/pirate-port-and-tall-ships-colonial-shuttered-wall-b82e360f) | Colonial Shuttered Wall Section | 76.2 KB | 288 | 3.14 × 3.40 × 0.58 |
| `stone_quay.glb` | [`pirate-port-and-tall-ships-stone-quay-section-338070a0`](https://3dassets.dev/assets/pirate-port-and-tall-ships-stone-quay-section-338070a0) | Stone Quay Section | 135.8 KB | 1,512 | 4.12 × 1.20 × 4.48 |
| `greek_ruin_brazier.glb` | [`mythic-underworld-and-olympus-ember-brazier-c636d069`](https://3dassets.dev/assets/mythic-underworld-and-olympus-ember-brazier-c636d069) | Ember Brazier | 11.0 KB | 184 | 1.00 × 1.42 × 1.00 |
| `greek_well.glb` | [`mythic-underworld-and-olympus-offering-well-fa16092c`](https://3dassets.dev/assets/mythic-underworld-and-olympus-offering-well-fa16092c) | Offering Well | 9.6 KB | 168 | 2.10 × 1.12 × 2.10 |
| `gothic_parapet.glb` | [`vampire-crypt-and-gothic-cathedral-gothic-parapet-d35ca801`](https://3dassets.dev/assets/vampire-crypt-and-gothic-cathedral-gothic-parapet-d35ca801) | Gothic Parapet | 109.8 KB | 1,824 | 4.00 × 1.26 × 0.54 |

## Poly Haven Photogrammetry Models (`public/models/cc0/`)

Packed from 1k `.gltf` + `.bin` + 512 px JPEG textures into self-contained `.glb` files via `scripts/fetch_cc0_models.py` (CC0 1.0 Universal).

| Local File | Poly Haven Asset | Source URL | Author(s) | Size | Tris | World BBox (m) |
| --- | --- | --- | --- | ---: | ---: | --- |
| `moon_rock_01.glb` | `moon_rock_01` | <https://polyhaven.com/a/moon_rock_01> | Greg Zaal, Rico Cilliers, Jenelle van Heerden, Dario Barresi | 501.1 KB | 18,668 | 0.21 × 0.08 × 0.11 |
| `moon_rock_03.glb` | `moon_rock_03` | <https://polyhaven.com/a/moon_rock_03> | Greg Zaal, Rico Cilliers, Jenelle van Heerden | 193.5 KB | 5,598 | 0.11 × 0.06 × 0.09 |
| `ph_fern_02.glb` | `fern_02` | <https://polyhaven.com/a/fern_02> | Rob Tuytel, Rico Cilliers | 242.4 KB | 6,232 | 0.99 × 0.43 × 0.89 |
| `ph_street_lamp_01.glb` | `street_lamp_01` | <https://polyhaven.com/a/street_lamp_01> | Josh Dean | 835.1 KB | 30,610 | 0.70 × 3.87 × 0.39 |
| `ph_rock_moss_01.glb` | `rock_moss_set_01` | <https://polyhaven.com/a/rock_moss_set_01> | Kless Gyzen | 1,520.0 KB | 63,127 | 2.66 × 1.77 × 3.37 |

## ambientCG CC0 Terrain PBR Textures & Water Normals (`public/textures/terrain/`)

| Local Prefix | Source | URL | License | Maps & Sizes |
| --- | --- | --- | --- | --- |
| `snow_*` | ambientCG `Snow014` | <https://ambientcg.com/view?id=Snow014> | CC0 1.0 | `albedo` (36.4 KB), `normal` (167.9 KB), `roughness` (196.5 KB) — 1024 px WebP |
| `cliff_rock_*` | ambientCG `Rock030` | <https://ambientcg.com/view?id=Rock030> | CC0 1.0 | `albedo` (312.9 KB), `normal` (545.0 KB), `roughness` (150.9 KB) — 1024 px WebP |
| `moss_ground_*` | ambientCG `Moss002` | <https://ambientcg.com/view?id=Moss002> | CC0 1.0 | `albedo` (380.2 KB), `normal` (484.9 KB), `roughness` (235.0 KB) — 1024 px WebP |
| `water_normal_a.webp` / `water_normal_b.webp` | Generated via `scripts/fetch_cc0_models.py` (NumPy FFT) | — | CC0 1.0 | 512 px seamless periodic OpenGL wave normals (53.8 KB / 70.6 KB) |

## Reproducing Assets

```powershell
cd frontend-babel-cosmic
python scripts/fetch_cc0_scans.py
python scripts/fetch_cc0_models.py
```

If any Poly Haven endpoint is unreachable, `fetch_cc0_scans.py` falls back cleanly to tileable NumPy/Pillow procedural generators so the pipeline never stalls.
