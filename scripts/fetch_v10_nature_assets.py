#!/usr/bin/env python3
"""Fetch v10 Route 1A CC0 nature assets (zero manual downloads, zero toy low-poly GLBs):
1. Poly Haven CC0 1K PBR sets -> WebP (bark_willow, bark_pine, river_pebbles, mud_bank)
2. Poly Haven CC0 photogrammetry 1K GLBs -> packed self-contained .glb (< 2.5 MB each)
   reusing fetch_cc0_models.fetch_polyhaven_glb
3. Poly Haven CC0 2K HDRIs -> public/hdri/{golden_dusk_2k,moonlit_night_2k}.hdr
4. High-res 1024x1024 feathered RGBA botanical atlases with RGB edge bleeding
   for crisp alphaToCoverage rendering (sakura_bough, snow_spruce_bough,
   willow_curtain_hd, marsh_reeds).
"""

from __future__ import annotations

import io
import json
import math
import sys
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import fetch_cc0_models as fcm  # noqa: E402

TEX_DIR = ROOT / "public" / "textures"
BARK_DIR = TEX_DIR / "bark"
TERRAIN_DIR = TEX_DIR / "terrain"
BOTANICAL_DIR = TEX_DIR / "botanical"
HDRI_DIR = ROOT / "public" / "hdri"
MODELS_DIR = ROOT / "public" / "models" / "cc0"

UA = "BABEL-CosmicLibrary-V10AssetFetch/1.0 (+CC0)"


def http_get(url: str, timeout: int = 90) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def http_get_json(url: str, timeout: int = 30) -> Any:
    return json.loads(http_get(url, timeout=timeout).decode("utf-8"))


def save_webp(img: Image.Image, path: Path, quality: int = 84) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="WEBP", quality=quality, method=5)
    return path.stat().st_size


def bleed_rgb_into_alpha(rgba: np.ndarray, iterations: int = 16) -> np.ndarray:
    """Propagate visible edge RGB into transparent pixels to kill dark mip halos."""
    out = rgba.astype(np.float32).copy()
    alpha = out[:, :, 3]
    valid = alpha > 16.0
    rgb = out[:, :, :3].copy()
    rgb[~valid] = 0.0

    for _ in range(iterations):
        if valid.all():
            break
        sum_rgb = np.zeros_like(rgb)
        cnt = np.zeros(valid.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            sv = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            sr = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            w = sv.astype(np.float32)
            sum_rgb += sr * w[:, :, None]
            cnt += w
        fill = (~valid) & (cnt > 0.0)
        if not fill.any():
            break
        rgb[fill] = sum_rgb[fill] / cnt[fill, None]
        valid[fill] = True

    out[:, :, :3] = np.clip(rgb, 0, 255)
    return out.astype(np.uint8)


# ---------------------------------------------------------------------------
# 1. Poly Haven CC0 1K PBR Texture Sets
# ---------------------------------------------------------------------------

def pick_texture_file(files_meta: dict[str, Any], candidates: list[str], res: str = "1k") -> str | None:
    for key in candidates:
        entry = files_meta.get(key)
        if not isinstance(entry, dict):
            continue
        res_block = entry.get(res) or entry.get("2k")
        if not isinstance(res_block, dict):
            continue
        for fmt in ("jpg", "png"):
            if fmt in res_block and "url" in res_block[fmt]:
                return res_block[fmt]["url"]
    return None


def fetch_polyhaven_pbr(
    out_dir: Path,
    prefix: str,
    slug_candidates: list[str],
    max_dim: int = 1024,
) -> dict[str, Any]:
    out_dir.mkdir(parents=True, exist_ok=True)
    albedo_p = out_dir / f"{prefix}_albedo.webp"
    normal_p = out_dir / f"{prefix}_normal.webp"
    rough_p = out_dir / f"{prefix}_roughness.webp"

    if albedo_p.exists() and normal_p.exists() and rough_p.exists():
        return {
            "prefix": prefix,
            "status": "cached",
            "bytes": albedo_p.stat().st_size + normal_p.stat().st_size + rough_p.stat().st_size,
        }

    last_err = None
    for slug in slug_candidates:
        try:
            meta = http_get_json(f"https://api.polyhaven.com/files/{slug}")
            info = http_get_json(f"https://api.polyhaven.com/info/{slug}")
            u_alb = pick_texture_file(meta, ["Diffuse", "col", "color", "albedo"])
            u_nrm = pick_texture_file(meta, ["nor_gl", "Normal"])
            u_rgh = pick_texture_file(meta, ["Rough", "roughness"])
            if not (u_alb and u_nrm and u_rgh):
                raise RuntimeError(f"Missing channels for {slug}: alb={bool(u_alb)} nrm={bool(u_nrm)} rgh={bool(u_rgh)}")

            total_bytes = 0
            for url, dest, is_gray, q in (
                (u_alb, albedo_p, False, 84),
                (u_nrm, normal_p, False, 86),
                (u_rgh, rough_p, True, 80),
            ):
                raw = http_get(url, timeout=60)
                img = Image.open(io.BytesIO(raw))
                img = img.convert("L").convert("RGB") if is_gray else img.convert("RGB")
                if max(img.size) > max_dim:
                    img = img.resize((max_dim, max_dim), Image.Resampling.LANCZOS)
                total_bytes += save_webp(img, dest, quality=q)

            return {
                "prefix": prefix,
                "slug": slug,
                "title": info.get("name", slug),
                "source": "Poly Haven",
                "license": "CC0 1.0",
                "url": f"https://polyhaven.com/a/{slug}",
                "bytes": total_bytes,
                "status": "downloaded",
            }
        except Exception as e:
            last_err = e
            print(f"  [warn] PBR {prefix} candidate {slug} failed: {e}")

    raise RuntimeError(f"All candidates failed for PBR {prefix}: {last_err}")


# ---------------------------------------------------------------------------
# 2. Poly Haven CC0 Photogrammetry 1K GLBs
# ---------------------------------------------------------------------------

def fetch_polyhaven_model_with_fallback(
    filename: str,
    slug_candidates: list[str],
    max_dim: int = 512,
    jpeg_quality: int = 78,
) -> dict[str, Any]:
    out = MODELS_DIR / filename
    last_err = None
    for slug in slug_candidates:
        try:
            info = fcm.fetch_polyhaven_glb(
                filename, slug, max_dim=max_dim, jpeg_quality=jpeg_quality, force=False
            )
            size_mb = out.stat().st_size / (1024 * 1024)
            if size_mb > 2.6:
                print(f"  [warn] {filename} ({slug}) too big ({size_mb:.2f} MB), trying next")
                out.unlink(missing_ok=True)
                last_err = f"file too big: {size_mb:.2f} MB"
                continue
            info["filename"] = filename
            info["size_kb"] = round(out.stat().st_size / 1024, 1)
            return info
        except Exception as e:
            last_err = e
            print(f"  [warn] GLB {filename} candidate {slug} failed: {e}")
    raise RuntimeError(f"All candidates failed for GLB {filename}: {last_err}")


# ---------------------------------------------------------------------------
# 3. Poly Haven CC0 2K HDRIs
# ---------------------------------------------------------------------------

def fetch_polyhaven_hdri(filename: str, slug_candidates: list[str]) -> dict[str, Any]:
    HDRI_DIR.mkdir(parents=True, exist_ok=True)
    dest = HDRI_DIR / filename
    if dest.exists() and dest.stat().st_size > 100_000:
        return {"filename": filename, "status": "cached", "size_kb": round(dest.stat().st_size / 1024, 1)}

    last_err = None
    for slug in slug_candidates:
        try:
            meta = http_get_json(f"https://api.polyhaven.com/files/{slug}")
            info = http_get_json(f"https://api.polyhaven.com/info/{slug}")
            hdr_entry = meta.get("hdri", {}).get("2k", {}).get("hdr")
            if not hdr_entry:
                raise RuntimeError(f"No 2k hdr for {slug}")
            raw = http_get(hdr_entry["url"], timeout=120)
            dest.write_bytes(raw)
            return {
                "filename": filename,
                "slug": slug,
                "title": info.get("name", slug),
                "source": "Poly Haven",
                "license": "CC0 1.0",
                "url": f"https://polyhaven.com/a/{slug}",
                "size_kb": round(len(raw) / 1024, 1),
                "status": "downloaded",
            }
        except Exception as e:
            last_err = e
            print(f"  [warn] HDRI {filename} candidate {slug} failed: {e}")
    raise RuntimeError(f"All candidates failed for HDRI {filename}: {last_err}")


# ---------------------------------------------------------------------------
# 4. Crisp 1024x1024 Feathered RGBA Botanical Atlases (zero dark mip halos!)
# ---------------------------------------------------------------------------

def _draw_rotated_ellipse(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    angle: float,
    fill: tuple[int, int, int, int],
    steps: int = 12,
) -> None:
    ca, sa = math.cos(angle), math.sin(angle)
    pts = []
    for k in range(steps):
        th = (k / steps) * math.tau
        px = math.cos(th) * rx
        py = math.sin(th) * ry
        pts.append((cx + px * ca - py * sa, cy + px * sa + py * ca))
    draw.polygon(pts, fill=fill)


def _draw_lance_leaf(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    length: float,
    width: float,
    angle: float,
    fill: tuple[int, int, int, int],
    vein: tuple[int, int, int, int] | None = None,
) -> None:
    ca, sa = math.cos(angle), math.sin(angle)
    pts_local = [
        (0.0, 0.0),
        (length * 0.25, width * 0.45),
        (length * 0.62, width * 0.36),
        (length, 0.0),
        (length * 0.62, -width * 0.36),
        (length * 0.25, -width * 0.45),
    ]
    pts = [(cx + px * ca - py * sa, cy + px * sa + py * ca) for px, py in pts_local]
    draw.polygon(pts, fill=fill)
    if vein:
        draw.line([(cx, cy), (cx + length * 0.85 * ca, cy + length * 0.85 * sa)], fill=vein, width=1)


def generate_willow_curtain_hd(dest: Path, size: int = 1024) -> int:
    """High-detail painterly Giverny weeping willow hanging curtain (1024x1024 RGBA)."""
    rng = np.random.default_rng(707)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    strands = 30
    for i in range(strands):
        u = i / max(strands - 1, 1)
        x0 = size * (0.06 + u * 0.88) + float(rng.uniform(-16, 16))
        # Arched dome start height so top silhouette NEVER looks like a flat rectangle!
        arch = abs(u - 0.5) * 2.0
        y0 = size * (0.015 + (arch ** 1.65) * 0.19) + float(rng.uniform(-12, 18))
        length = size * float(rng.uniform(0.62, 0.94)) * (0.86 + 0.14 * (1.0 - arch))
        sway1 = float(rng.uniform(-34, 34))
        sway2 = sway1 + float(rng.uniform(-30, 30))

        # Slender olive-brown hanging stem
        pts = []
        segs = 28
        for s in range(segs + 1):
            t = s / segs
            it = 1.0 - t
            px = it * it * x0 + 2 * it * t * (x0 + sway1 * 0.55) + t * t * (x0 + sway2)
            py = y0 + t * min(length, size * 0.98 - y0)
            pts.append((px, py))
        draw.line(pts, fill=(72, 86, 52, 225), width=max(2, int(size / 360)))

        # Alternating tapered lance leaves along stem with Monet chartreuse -> sage -> cool blue-green depth
        leaf_n = int(rng.integers(30, 44))
        for j in range(leaf_n):
            t = 0.02 + (j / leaf_n) * 0.96
            it = 1.0 - t
            px = it * it * x0 + 2 * it * t * (x0 + sway1 * 0.55) + t * t * (x0 + sway2)
            py = y0 + t * min(length, size * 0.98 - y0)
            side = -1.0 if (j % 2 == 0) else 1.0
            ang = math.pi * 0.5 + side * float(rng.uniform(0.28, 0.78))
            ll = size * float(rng.uniform(0.042, 0.072)) * (1.0 - t * 0.30)
            lw = ll * float(rng.uniform(0.18, 0.26))
            tone = float(rng.random())
            # Sunlit chartreuse outer/lower tips vs cool deep sage inner strands
            depth_bias = 0.16 if (0.2 < u < 0.8) else -0.10
            val = tone + depth_bias + t * 0.12
            if val > 0.78:
                col = (168, 196, 122, 245)
                vein = (206, 224, 158, 140)
            elif val > 0.45:
                col = (118, 154, 96, 248)
                vein = (158, 186, 128, 115)
            elif val > 0.20:
                col = (78, 116, 78, 248)
                vein = (108, 142, 100, 95)
            else:
                col = (54, 86, 62, 242)
                vein = None
            _draw_lance_leaf(draw, px, py, ll, lw, ang, col, vein)

    arr = bleed_rgb_into_alpha(np.array(img), iterations=18)
    out = Image.fromarray(arr, mode="RGBA")
    return save_webp(out, dest, quality=86)


def generate_sakura_bough(dest: Path, size: int = 1024) -> int:
    """Painterly layered Edo cherry blossom clusters on slender dark twigs (1024x1024 RGBA)."""
    rng = np.random.default_rng(505)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    twigs: list[list[tuple[float, float, float]]] = [
        [(0.06 * size, 0.72 * size, 17.0), (0.30 * size, 0.56 * size, 12.5), (0.56 * size, 0.44 * size, 8.5), (0.78 * size, 0.30 * size, 5.0), (0.93 * size, 0.22 * size, 2.2)],
        [(0.26 * size, 0.58 * size, 8.5), (0.35 * size, 0.36 * size, 5.0), (0.44 * size, 0.19 * size, 2.2)],
        [(0.42 * size, 0.50 * size, 7.8), (0.58 * size, 0.66 * size, 4.6), (0.75 * size, 0.74 * size, 2.2)],
        [(0.54 * size, 0.46 * size, 6.8), (0.64 * size, 0.24 * size, 4.0), (0.74 * size, 0.12 * size, 1.8)],
        [(0.66 * size, 0.40 * size, 5.5), (0.79 * size, 0.54 * size, 3.2), (0.90 * size, 0.59 * size, 1.8)],
        [(0.20 * size, 0.64 * size, 7.0), (0.18 * size, 0.44 * size, 4.0), (0.27 * size, 0.26 * size, 1.8)],
    ]

    for branch in twigs:
        for k in range(len(branch) - 1):
            x0, y0, w0 = branch[k]
            x1, y1, _ = branch[k + 1]
            draw.line([(x0, y0), (x1, y1)], fill=(54, 36, 34, 248), width=max(2, int(w0)))

    # Subtle bronze-green young sakura leaves tucked under clusters
    for branch in twigs:
        for k in range(len(branch) - 1):
            x0, y0, _ = branch[k]
            x1, y1, _ = branch[k + 1]
            for _ in range(9):
                t = float(rng.uniform(0.0, 1.0))
                cx = x0 + (x1 - x0) * t + float(rng.uniform(-48, 48))
                cy = y0 + (y1 - y0) * t + float(rng.uniform(-40, 48))
                if rng.random() < 0.60:
                    _draw_lance_leaf(
                        draw, cx, cy,
                        float(rng.uniform(32, 56)),
                        float(rng.uniform(13, 22)),
                        float(rng.uniform(0, math.tau)),
                        (104, 126, 78, 228),
                        (138, 156, 104, 110),
                    )

    def draw_blossom(cx: float, cy: float, radius: float, shade: float) -> None:
        base_rot = float(rng.uniform(0, math.tau))
        r = int(np.clip(226 + shade * 28, 198, 255))
        g = int(np.clip(154 + shade * 78, 128, 242))
        b = int(np.clip(174 + shade * 68, 148, 246))
        # Subtle darker outer base layer for volumetric petal cup depth
        for p in range(5):
            pa = base_rot + p * (math.tau / 5.0)
            px = cx + math.cos(pa) * radius * 0.50
            py = cy + math.sin(pa) * radius * 0.50
            _draw_rotated_ellipse(draw, px, py, radius * 0.54, radius * 0.40, pa, (max(0, r - 22), max(0, g - 28), max(0, b - 20), 235))
        for p in range(5):
            pa = base_rot + p * (math.tau / 5.0)
            px = cx + math.cos(pa) * radius * 0.58
            py = cy + math.sin(pa) * radius * 0.58
            _draw_rotated_ellipse(draw, px, py, radius * 0.50, radius * 0.36, pa, (r, g, b, 248))
            # Soft highlight tip
            hx = cx + math.cos(pa) * radius * 0.72
            hy = cy + math.sin(pa) * radius * 0.72
            _draw_rotated_ellipse(draw, hx, hy, radius * 0.28, radius * 0.20, pa, (255, 244, 246, 155))
        draw.ellipse(
            [cx - radius * 0.20, cy - radius * 0.20, cx + radius * 0.20, cy + radius * 0.20],
            fill=(192, 92, 118, 238),
        )
        for s in range(5):
            sa = base_rot + s * (math.tau / 5.0) + 0.3
            sx = cx + math.cos(sa) * radius * 0.25
            sy = cy + math.sin(sa) * radius * 0.25
            draw.ellipse([sx - 2, sy - 2, sx + 2, sy + 2], fill=(246, 212, 120, 245))

    centers = []
    for branch in twigs:
        for k in range(len(branch) - 1):
            x0, y0, _ = branch[k]
            x1, y1, _ = branch[k + 1]
            n_cl = 18 if k == 0 else 24
            for _ in range(n_cl):
                t = float(rng.uniform(0.0, 1.0))
                cx = x0 + (x1 - x0) * t + float(rng.uniform(-86, 86))
                cy = y0 + (y1 - y0) * t + float(rng.uniform(-76, 76))
                if 28 < cx < size - 28 and 28 < cy < size - 28:
                    # Bias sunlight toward upper-right
                    sun_bias = 0.28 * (cx / size) + 0.22 * (1.0 - cy / size)
                    sh = float(np.clip(rng.uniform(-0.1, 0.7) + sun_bias, 0.0, 1.0))
                    centers.append((cx, cy, float(rng.uniform(16, 33)), sh))
    centers.sort(key=lambda c: c[3])
    for cx, cy, rad, sh in centers:
        draw_blossom(cx, cy, rad, sh)

    # Subtle fine organic grain on RGB only
    arr = np.array(img).astype(np.float32)
    grain = rng.normal(0.0, 3.2, (size, size, 1)).astype(np.float32)
    arr[:, :, :3] = np.clip(arr[:, :, :3] + grain, 0, 255)
    arr = bleed_rgb_into_alpha(arr.astype(np.uint8), iterations=18)
    out = Image.fromarray(arr, mode="RGBA")
    return save_webp(out, dest, quality=86)


def generate_snow_spruce_bough(dest: Path, size: int = 1024) -> int:
    """Dense boreal spruce needle spray with crisp organic noise-masked snow dusting (1024x1024 RGBA)."""
    rng = np.random.default_rng(1010)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    cx0, cy0 = size * 0.5, size * 0.08
    # Multi-layer dense conifer fan: primary shoots + secondary forked branchlets
    shoots = 17
    shoot_lines = []
    for i in range(shoots):
        u = (i / (shoots - 1)) * 2.0 - 1.0
        spread = u * size * 0.45
        length = size * (0.84 - 0.34 * (abs(u) ** 1.10))
        mx = cx0 + spread * 0.50 + float(rng.uniform(-16, 16))
        my = cy0 + length * 0.46
        ex = cx0 + spread + float(rng.uniform(-18, 18))
        ey = cy0 + length + float(rng.uniform(-12, 16))
        shoot_lines.append((cx0, cy0, mx, my, ex, ey, abs(u)))

        # Forked lateral sub-shoots filling body densely like real Norway spruce
        if i % 2 == 0 and abs(u) < 0.85:
            for side in (-1.0, 1.0):
                t_f = float(rng.uniform(0.28, 0.62))
                it = 1.0 - t_f
                fx0 = it * it * cx0 + 2 * it * t_f * mx + t_f * t_f * ex
                fy0 = it * it * cy0 + 2 * it * t_f * my + t_f * t_f * ey
                flen = length * float(rng.uniform(0.28, 0.42))
                fang = math.atan2(ey - cy0, ex - cx0) + side * float(rng.uniform(0.32, 0.55))
                fx1 = fx0 + math.cos(fang) * flen
                fy1 = fy0 + math.sin(fang) * flen
                fmx = (fx0 + fx1) * 0.5 + side * 8.0
                fmy = (fy0 + fy1) * 0.5 - 6.0
                shoot_lines.append((fx0, fy0, fmx, fmy, fx1, fy1, abs(u) + 0.15))

    # Rich dense needle sprays (dark cool pine underside -> mid emerald-teal -> frosted olive tips)
    for x0, y0, mx, my, ex, ey, au in shoot_lines:
        segs = 40
        for s in range(segs):
            t = s / segs
            it = 1.0 - t
            px = it * it * x0 + 2 * it * t * mx + t * t * ex
            py = it * it * y0 + 2 * it * t * my + t * t * ey
            dx = 2 * it * (mx - x0) + 2 * t * (ex - mx)
            dy = 2 * it * (my - y0) + 2 * t * (ey - my)
            base_ang = math.atan2(dy, dx)
            for side in (-1.0, 1.0):
                for _ in range(4):
                    ang = base_ang + side * float(rng.uniform(0.30, 1.15))
                    nl = size * float(rng.uniform(0.032, 0.068)) * (1.0 - t * 0.25)
                    tone = float(rng.uniform(0.0, 1.0)) + t * 0.18
                    if tone < 0.35:
                        col = (18, 38, 36, 250)
                    elif tone < 0.72:
                        col = (28, 56, 48, 250)
                    elif tone < 0.94:
                        col = (44, 78, 62, 248)
                    else:
                        col = (74, 108, 92, 244)
                    _draw_lance_leaf(draw, px, py, nl, max(3.8, nl * 0.16), ang, col)

    # Subtle woody spines nestled inside needles
    for x0, y0, mx, my, ex, ey, _ in shoot_lines[:shoots]:
        draw.line([(x0, y0), (mx, my), (ex, ey)], fill=(48, 36, 28, 220), width=3)

    # Organic pixel-level drifted snow frosting adhering ONLY to existing pine needles!
    arr = np.array(img).astype(np.float32)
    alpha = arr[:, :, 3] / 255.0

    # Generate multi-octave periodic-style noise via bilinear upsampling of random grids
    def fbm_grid(sz: int, octs: list[tuple[int, float]]) -> np.ndarray:
        acc = np.zeros((sz, sz), dtype=np.float32)
        wsum = 0.0
        for gsz, w in octs:
            g = rng.random((gsz, gsz)).astype(np.float32)
            up = np.array(Image.fromarray((g * 255).astype(np.uint8)).resize((sz, sz), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0
            acc += up * w
            wsum += w
        return acc / max(wsum, 1e-6)

    snow_n = fbm_grid(size, [(10, 0.45), (24, 0.30), (56, 0.15), (128, 0.10)])
    # Higher probability of settled snow on upper-central crown & upper edges of needles (like real photos)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / float(size)
    top_weight = np.clip(1.0 - yy * 0.85, 0.05, 1.0)
    # Detect upper-facing edges inside alpha silhouette
    shifted_down = np.roll(alpha, 12, axis=0)
    ridge_mask = np.clip(alpha - shifted_down * 0.65, 0.0, 1.0)
    snow_field = snow_n * 0.68 + top_weight * 0.32 + ridge_mask * 0.38
    # Keep dark green pine needles strongly visible underneath!
    snow_amt = np.clip((snow_field - 0.66) * 3.8, 0.0, 0.92) * (alpha > 0.35).astype(np.float32)
    # Soft blue-grey shadow tint -> crisp twilight snow highlight
    shade_t = np.clip((snow_field - 0.66) * 2.6, 0.0, 1.0)
    snow_r = 176.0 + shade_t * 68.0
    snow_g = 198.0 + shade_t * 50.0
    snow_b = 224.0 + shade_t * 28.0

    arr[:, :, 0] = arr[:, :, 0] * (1.0 - snow_amt) + snow_r * snow_amt
    arr[:, :, 1] = arr[:, :, 1] * (1.0 - snow_amt) + snow_g * snow_amt
    arr[:, :, 2] = arr[:, :, 2] * (1.0 - snow_amt) + snow_b * snow_amt
    # Slight fine grain breaking flat tones
    grain = rng.normal(0.0, 2.5, (size, size, 1)).astype(np.float32)
    arr[:, :, :3] = np.clip(arr[:, :, :3] + grain, 0, 255)

    out_arr = bleed_rgb_into_alpha(arr.astype(np.uint8), iterations=18)
    out = Image.fromarray(out_arr, mode="RGBA")
    return save_webp(out, dest, quality=86)


def generate_marsh_reeds(dest: Path, size: int = 1024) -> int:
    """Gracefully curving lakeside sedge/reed blades & organic fuzzy cattail stalks."""
    rng = np.random.default_rng(777)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")

    blades = 58
    for i in range(blades):
        u = i / max(blades - 1, 1)
        x0 = size * (0.06 + u * 0.88) + float(rng.uniform(-22, 22))
        y0 = size * 0.995
        h = size * float(rng.uniform(0.38, 0.92))
        lean1 = float(rng.uniform(-60, 60))
        lean2 = lean1 + float(rng.uniform(-140, 140))
        bw = size * float(rng.uniform(0.008, 0.017))

        pts_l = []
        pts_r = []
        segs = 20
        for s in range(segs + 1):
            t = s / segs
            it = 1.0 - t
            cx = it * it * x0 + 2 * it * t * (x0 + lean1) + t * t * (x0 + lean2)
            cy = y0 - h * t + (t ** 3) * abs(lean2) * 0.14
            half = bw * 0.5 * (1.0 - t ** 1.25 * 0.92)
            pts_l.append((cx - half, cy))
            pts_r.append((cx + half, cy))
        poly = pts_l + list(reversed(pts_r))

        tone = float(rng.random())
        if tone > 0.72:
            col = (128, 152, 86, 245)
        elif tone > 0.36:
            col = (80, 114, 66, 248)
        else:
            col = (48, 78, 50, 248)
        draw.polygon(poly, fill=col)

    # 4 gracefully leaning organic fuzzy cattails (drawn as overlapping textured ellipses, zero pills!)
    for _ in range(4):
        bx = size * float(rng.uniform(0.20, 0.80))
        bh = size * float(rng.uniform(0.68, 0.88))
        lean = float(rng.uniform(-85, 85))
        mx = bx + lean * 0.35
        my = size - bh * 0.55
        tx = bx + lean
        ty = size - bh
        stem_pts = []
        for s in range(18):
            t = s / 17.0
            it = 1.0 - t
            sx = it * it * bx + 2 * it * t * mx + t * t * tx
            sy = it * it * size + 2 * it * t * my + t * t * ty
            stem_pts.append((sx, sy))
        draw.line(stem_pts, fill=(68, 92, 52, 248), width=5)

        for k in range(28):
            t = 0.76 + (k / 28.0) * 0.18
            it = 1.0 - t
            sx = it * it * bx + 2 * it * t * mx + t * t * tx
            sy = it * it * size + 2 * it * t * my + t * t * ty
            rad_x = 9.0 + math.sin((k / 28.0) * math.pi) * 6.5 + float(rng.uniform(-1.5, 1.5))
            rad_y = 6.0 + float(rng.uniform(-1.0, 2.0))
            c_sh = int(rng.uniform(-12, 18))
            draw.ellipse([sx - rad_x, sy - rad_y, sx + rad_x, sy + rad_y], fill=(max(0, 74 + c_sh), max(0, 44 + c_sh // 2), max(0, 28 + c_sh // 3), 248))

    arr = np.array(img).astype(np.float32)
    grain = rng.normal(0.0, 2.8, (size, size, 1)).astype(np.float32)
    arr[:, :, :3] = np.clip(arr[:, :, :3] + grain, 0, 255)
    out_arr = bleed_rgb_into_alpha(arr.astype(np.uint8), iterations=18)
    out = Image.fromarray(out_arr, mode="RGBA")
    return save_webp(out, dest, quality=86)


def main() -> int:
    manifest: dict[str, Any] = {"pbr": [], "models": [], "hdri": [], "botanical": []}

    print("=== [1/4] Poly Haven CC0 Bark & Terrain PBRs ===")
    pbr_specs = [
        (BARK_DIR, "bark_willow", ["bark_brown_02", "bark_willow", "bark_brown_01", "rough_wood"]),
        (BARK_DIR, "bark_pine", ["pine_bark", "bark_brown_01", "bark_brown_02", "tree_bark"]),
        (TERRAIN_DIR, "river_pebbles", ["river_small_rocks", "coast_sand_rocks_02", "pebbles_02", "aerial_beach_01"]),
        (TERRAIN_DIR, "mud_bank", ["mud_forest", "forest_leaves_02", "brown_mud_02", "brown_mud"]),
    ]
    for out_dir, prefix, slugs in pbr_specs:
        res = fetch_polyhaven_pbr(out_dir, prefix, slugs, max_dim=1024)
        print(f"  {prefix}: {res['status']} ({res.get('slug', '?')}) {res['bytes']/1024:.1f} KB")
        manifest["pbr"].append(res)

    print("=== [2/4] Poly Haven CC0 Photogrammetry 1K GLBs ===")
    glb_specs = [
        ("ph_boulder_01.glb", ["boulder_01", "namaqualand_boulder_02", "namaqualand_boulder_03", "rock_07"]),
        ("ph_tree_stump_01.glb", ["tree_stump_01", "tree_stump_02", "stump_01"]),
        ("ph_coastal_rock_01.glb", ["namaqualand_boulder_03", "namaqualand_boulder_05", "rock_face_03", "rock_07"]),
    ]
    for fname, slugs in glb_specs:
        res = fetch_polyhaven_model_with_fallback(fname, slugs, max_dim=512, jpeg_quality=78)
        print(f"  {fname}: {res.get('slug', '?')} tris={res.get('triangles')} {res.get('size_kb')} KB")
        manifest["models"].append(res)

    print("=== [3/4] Poly Haven CC0 2K HDRIs ===")
    hdri_specs = [
        ("golden_dusk_2k.hdr", ["table_mountain_1_puresky", "kloofendal_48d_partly_cloudy_puresky"]),
        ("moonlit_night_2k.hdr", ["moonlit_golf", "dikhololo_night", "kloppenheim_02_puresky"]),
    ]
    for fname, slugs in hdri_specs:
        res = fetch_polyhaven_hdri(fname, slugs)
        print(f"  {fname}: {res['status']} ({res.get('slug', '?')}) {res['size_kb']} KB")
        manifest["hdri"].append(res)

    print("=== [4/4] Generating 1024x1024 Feathered Botanical Atlases ===")
    BOTANICAL_DIR.mkdir(parents=True, exist_ok=True)
    for fname, gen_fn in (
        ("willow_curtain_hd.webp", generate_willow_curtain_hd),
        ("sakura_bough.webp", generate_sakura_bough),
        ("snow_spruce_bough.webp", generate_snow_spruce_bough),
        ("marsh_reeds.webp", generate_marsh_reeds),
    ):
        dest = BOTANICAL_DIR / fname
        b = gen_fn(dest, size=1024)
        print(f"  {fname}: {b/1024:.1f} KB")
        manifest["botanical"].append({"filename": fname, "size_kb": round(b / 1024, 1)})

    mpath = MODELS_DIR / "_v10_manifest.json"
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Manifest written to {mpath}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
