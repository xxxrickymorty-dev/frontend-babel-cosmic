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

## Reproducing Assets

```powershell
cd frontend-babel-cosmic
python scripts/fetch_cc0_scans.py
```

If any Poly Haven endpoint is unreachable, the script falls back cleanly to tileable NumPy/Pillow procedural generators so the pipeline never stalls.
