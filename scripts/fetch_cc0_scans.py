"""Fetch CC0 1K PBR scan channels & pure sky HDRI from Poly Haven API,
convert to optimized WebP under public/textures/scans/, repair the flat
public/textures/travertine_normal.webp with real mineral normal data, and
generate feathered RGBA botanical atlases under public/textures/botanical/.

Channel-only CC0 philosophy: scans supply realistic micro-normal & roughness
structure while preserving BABEL's curated literary color palettes.
"""

from __future__ import annotations

import io
import json
import math
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
TEX_DIR = ROOT / "public" / "textures"
SCANS_DIR = TEX_DIR / "scans"
BOTANICAL_DIR = TEX_DIR / "botanical"
HDRI_DIR = ROOT / "public" / "hdri"

UA = {"User-Agent": "BABEL-CosmicLibrary-AssetFetch/1.0 (+CC0)"}
API_BASE = "https://api.polyhaven.com"

SESSION = requests.Session()
SESSION.headers.update(UA)


# ---------------------------------------------------------------------------
# Helpers: Seamless periodic noise, normal generation & alpha RGB bleeding
# ---------------------------------------------------------------------------

def periodic_noise(h: int, w: int, sigma_px: float, rng: np.random.Generator) -> np.ndarray:
    """Generate seamlessly tileable Gaussian-smoothed noise normalized to [0, 1]."""
    raw = rng.standard_normal((h, w)).astype(np.float32)
    fy = np.fft.fftfreq(h).astype(np.float32)[:, None]
    fx = np.fft.fftfreq(w).astype(np.float32)[None, :]
    # Convert spatial sigma to frequency domain Gaussian
    k2 = (2.0 * np.pi * sigma_px) ** 2
    filt = np.exp(-0.5 * k2 * (fx * fx + fy * fy))
    out = np.fft.ifft2(np.fft.fft2(raw) * filt).real.astype(np.float32)
    lo, hi = float(out.min()), float(out.max())
    if hi - lo < 1e-8:
        return np.zeros((h, w), dtype=np.float32)
    return (out - lo) / (hi - lo)


def periodic_fbm(
    size: int,
    octaves: list[tuple[float, float]],
    seed: int = 42,
) -> np.ndarray:
    """Multi-octave seamless fBm from list of (sigma_px, weight)."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    wsum = 0.0
    for sigma, weight in octaves:
        acc += periodic_noise(size, size, sigma, rng) * weight
        wsum += weight
    acc /= max(wsum, 1e-6)
    lo, hi = float(acc.min()), float(acc.max())
    return (acc - lo) / max(hi - lo, 1e-6)


def height_to_normal_gl(height: np.ndarray, strength: float = 2.0) -> np.ndarray:
    """Convert periodic [0, 1] heightfield to OpenGL tangent-space normal uint8 RGB.
    OpenGL convention: +X right, +Y up (so -dH/dy), +Z outward.
    """
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5
    nx = -dx * strength
    ny = dy * strength  # flip Y for OpenGL +Y up
    nz = np.ones_like(height, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack(
        [
            (nx * inv_len * 0.5 + 0.5),
            (ny * inv_len * 0.5 + 0.5),
            (nz * inv_len * 0.5 + 0.5),
        ],
        axis=-1,
    )
    return np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)


def save_webp(img: Image.Image, path: Path, quality: int = 85, lossless: bool = False) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    kwargs: dict[str, Any] = {"format": "WEBP", "method": 6}
    if lossless:
        kwargs["lossless"] = True
    else:
        kwargs["quality"] = quality
    img.save(path, **kwargs)
    return path.stat().st_size


def save_gray_webp(arr: np.ndarray, path: Path, quality: int = 84) -> int:
    u8 = np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8)
    img = Image.fromarray(u8, mode="L").convert("RGB")
    return save_webp(img, path, quality=quality)


def bleed_rgb_into_alpha(rgba: np.ndarray, iterations: int = 12) -> np.ndarray:
    """Propagate visible edge RGB into transparent pixels to avoid dark mip halos."""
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
        fill = (~valid) & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = sum_rgb[fill] / cnt[fill, None]
        valid = valid | fill

    out[:, :, :3] = np.clip(rgb, 0, 255)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------------------
# High-craft procedural fallbacks (used if Poly Haven lacks/fails an asset)
# ---------------------------------------------------------------------------

def generate_fabric_wool(size: int = 512) -> dict[str, int]:
    """2x2 diagonal twill woven wool normal & roughness (seamless 512x512)."""
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    freq = 64.0  # threads across tile (multiple of 4 for seamless 2x2 twill)
    u = x / size * freq
    v = y / size * freq

    # Warp (vertical) & weft (horizontal) cylindrical yarn profiles
    cell_u = np.floor(u).astype(np.int32)
    cell_v = np.floor(v).astype(np.int32)
    fu = u - np.floor(u)
    fv = v - np.floor(v)

    twill_phase = (cell_u + cell_v) % 4
    warp_on_top = twill_phase < 2

    # Yarn twist micro-ridges along thread axis
    warp_twist = 0.08 * np.sin(2.0 * np.pi * (fv * 3.0 + (fu - 0.5) * 1.6))
    weft_twist = 0.08 * np.sin(2.0 * np.pi * (fu * 3.0 + (fv - 0.5) * 1.6))

    warp_h = np.sqrt(np.clip(1.0 - ((fu - 0.5) * 2.05) ** 2, 0.0, 1.0)) * (
        0.78 + 0.22 * np.cos(2.0 * np.pi * ((fv + (cell_u % 4) * 0.25) * 0.25))
    ) + warp_twist
    weft_h = np.sqrt(np.clip(1.0 - ((fv - 0.5) * 2.05) ** 2, 0.0, 1.0)) * (
        0.78 + 0.22 * np.cos(2.0 * np.pi * ((fu + (cell_v % 4) * 0.25) * 0.25))
    ) + weft_twist

    # Smooth weave transition between warp & weft
    weave = np.where(warp_on_top, np.maximum(warp_h, weft_h * 0.45), np.maximum(weft_h, warp_h * 0.45))

    # Brushed wool nap / subtle organic slub variation
    nap_fine = periodic_fbm(size, [(1.2, 0.6), (3.0, 0.4)], seed=101)
    nap_macro = periodic_fbm(size, [(14.0, 0.65), (32.0, 0.35)], seed=102)
    height = np.clip(0.72 * weave + 0.20 * nap_fine + 0.08 * nap_macro, 0.0, 1.0)

    # Normal map (moderate crispness so grazing sheen catches the twill without moire)
    normal_rgb = height_to_normal_gl(height, strength=3.4)
    # Matte wool roughness: raised yarn crowns slightly fuzzier/brighter (0.78–0.96)
    rough = np.clip(0.78 + 0.12 * (1.0 - height) + 0.06 * nap_macro, 0.72, 0.98)

    n_bytes = save_webp(Image.fromarray(normal_rgb, mode="RGB"), SCANS_DIR / "fabric_wool_normal.webp", quality=92)
    r_bytes = save_gray_webp(rough, SCANS_DIR / "fabric_wool_roughness.webp", quality=84)
    return {"normal": n_bytes, "roughness": r_bytes}


def generate_metal_wear(size: int = 512) -> dict[str, int]:
    """Hammered copper / aged iron micro-normal & patina roughness (seamless 512x512)."""
    rng = np.random.default_rng(2026)
    # Voronoi-like peened hammer facets wrapped toroidally
    n_pts = 210
    py = rng.uniform(0, size, n_pts).astype(np.float32)
    px = rng.uniform(0, size, n_pts).astype(np.float32)

    gy, gx = np.mgrid[0:size, 0:size].astype(np.float32)
    d1 = np.full((size, size), 1e9, dtype=np.float32)
    d2 = np.full((size, size), 1e9, dtype=np.float32)

    # Chunk over points to keep memory tiny
    for i in range(n_pts):
        dy = np.abs(gy - py[i])
        dx = np.abs(gx - px[i])
        dy = np.minimum(dy, size - dy)
        dx = np.minimum(dx, size - dx)
        dist = np.sqrt(dx * dx + dy * dy)
        closer = dist < d1
        d2 = np.where(closer, d1, np.minimum(d2, dist))
        d1 = np.where(closer, dist, d1)

    # Concave circular dimple profile + subtle ridge edge
    dimple = np.clip((d1 / 28.0) ** 1.65, 0.0, 1.0)
    ridge = np.exp(-((d2 - d1) / 3.2) ** 2) * 0.25
    micro = periodic_fbm(size, [(1.1, 0.45), (3.5, 0.35), (12.0, 0.20)], seed=303)
    # Subtle fine directional brushing
    brush = periodic_noise(size, size, 0.7, np.random.default_rng(304))
    brush_h = np.fft.ifft(np.fft.fft(brush, axis=1) * np.exp(-0.5 * (2 * np.pi * 16 * np.fft.fftfreq(size))[None, :] ** 2), axis=1).real
    brush_h = (brush_h - brush_h.min()) / max(brush_h.max() - brush_h.min(), 1e-6)

    height = np.clip(0.55 * dimple + 0.14 * ridge + 0.20 * micro + 0.11 * brush_h, 0.0, 1.0)
    normal_rgb = height_to_normal_gl(height, strength=4.2)

    # Roughness: worn hammer crests glossier (0.24), concave oxidation pits rougher (0.58)
    patina = periodic_fbm(size, [(8.0, 0.55), (26.0, 0.45)], seed=305)
    rough = np.clip(0.24 + 0.22 * (1.0 - dimple) + 0.16 * patina + 0.08 * micro, 0.20, 0.72)

    n_bytes = save_webp(Image.fromarray(normal_rgb, mode="RGB"), SCANS_DIR / "metal_wear_normal.webp", quality=92)
    r_bytes = save_gray_webp(rough, SCANS_DIR / "metal_wear_roughness.webp", quality=84)
    return {"normal": n_bytes, "roughness": r_bytes}


def generate_procedural_scan_fallback(prefix: str, size: int = 512, seed: int = 10) -> dict[str, int]:
    """Generate clean tileable mineral/ground fallback maps if Poly Haven is unreachable."""
    h = periodic_fbm(size, [(1.5, 0.30), (5.0, 0.30), (16.0, 0.25), (42.0, 0.15)], seed=seed)
    n_rgb = height_to_normal_gl(h, strength=4.8 if "lunar" in prefix else 3.2)
    r = np.clip(0.58 + 0.34 * (1.0 - h), 0.35, 0.96)
    out: dict[str, int] = {}

    if prefix == "concrete_wall":
        base = 0.62 + 0.16 * (h - 0.5)
        alb = np.stack([base, base * 0.99, base * 0.96], axis=-1)
    elif prefix == "granite_tile":
        speck = periodic_noise(size, size, 1.0, np.random.default_rng(seed + 9))
        base = 0.54 + 0.20 * (h - 0.5) + 0.12 * (speck - 0.5)
        alb = np.stack([base * 1.01, base, base * 0.97], axis=-1)
    elif prefix == "leafy_grass":
        alb = np.stack([0.24 + 0.16 * h, 0.39 + 0.22 * h, 0.18 + 0.10 * h], axis=-1)
    else:  # lunar_gravel
        base = 0.44 + 0.26 * (h - 0.5)
        alb = np.stack([base, base * 0.99, base * 0.98], axis=-1)

    alb_img = Image.fromarray(np.clip(alb * 255.0 + 0.5, 0, 255).astype(np.uint8), mode="RGB")
    out["albedo"] = save_webp(alb_img, SCANS_DIR / f"{prefix}_albedo.webp", quality=84)
    out["normal"] = save_webp(Image.fromarray(n_rgb, mode="RGB"), SCANS_DIR / f"{prefix}_normal.webp", quality=92)
    if prefix != "leafy_grass":
        out["roughness"] = save_gray_webp(r, SCANS_DIR / f"{prefix}_roughness.webp", quality=84)
    return out


# ---------------------------------------------------------------------------
# Poly Haven API fetcher
# ---------------------------------------------------------------------------

def fetch_json(url: str, timeout: float = 12.0) -> dict[str, Any]:
    resp = SESSION.get(url, timeout=timeout)
    resp.raise_for_status()
    return resp.json()


def download_bytes(url: str, timeout: float = 25.0) -> bytes:
    resp = SESSION.get(url, timeout=timeout)
    resp.raise_for_status()
    return resp.content


def to_8bit_pil(im: Image.Image, target_mode: str) -> Image.Image:
    """Safely convert 8-bit or 16-bit PNGs (I;16 / I / F) to 8-bit Pillow RGB without white-clipping."""
    arr = np.asarray(im)
    if arr.dtype == np.uint16 or im.mode in ("I;16", "I;16B", "I;16L", "I;16N"):
        f = arr.astype(np.float32) / 65535.0
        u8 = np.clip(f * 255.0 + 0.5, 0, 255).astype(np.uint8)
        if u8.ndim == 2:
            return Image.fromarray(u8, mode="L").convert(target_mode)
        return Image.fromarray(u8[:, :, :3], mode="RGB").convert(target_mode)
    if im.mode == "I":
        f = arr.astype(np.float32)
        scale = 65535.0 if f.max() > 255.0 else 255.0
        u8 = np.clip(f / scale * 255.0 + 0.5, 0, 255).astype(np.uint8)
        return Image.fromarray(u8, mode="L").convert(target_mode)
    if im.mode == "F":
        f = arr.astype(np.float32)
        scale = 1.0 if f.max() <= 1.01 else 255.0
        u8 = np.clip(f / scale * 255.0 + 0.5, 0, 255).astype(np.uint8)
        return Image.fromarray(u8, mode="L").convert(target_mode)
    if target_mode == "L":
        return im.convert("L").convert("RGB")
    return im.convert("RGB")


def pick_channel_url(files_json: dict[str, Any], channel_keys: list[str], res: str = "1k") -> str | None:
    for key in channel_keys:
        node = files_json.get(key)
        if not isinstance(node, dict):
            continue
        res_node = node.get(res) or node.get("1k") or node.get("2k")
        if not isinstance(res_node, dict):
            continue
        for fmt in ("png", "jpg"):
            entry = res_node.get(fmt)
            if isinstance(entry, dict) and entry.get("url"):
                return str(entry["url"])
    return None


def fetch_polyhaven_scan(
    asset_id: str,
    prefix: str,
    want_channels: tuple[str, ...],
    max_dim: int = 1024,
) -> dict[str, Any]:
    meta: dict[str, Any] = {
        "asset_id": asset_id,
        "prefix": prefix,
        "source": f"https://polyhaven.com/a/{asset_id}",
        "license": "CC0 1.0",
        "authors": [],
        "files": {},
        "fallback": False,
    }
    try:
        files_json = fetch_json(f"{API_BASE}/files/{asset_id}")
        try:
            info_json = fetch_json(f"{API_BASE}/info/{asset_id}")
            authors = info_json.get("authors") or {}
            if isinstance(authors, dict):
                meta["authors"] = list(authors.keys())
            elif isinstance(authors, list):
                meta["authors"] = [str(a) for a in authors]
        except Exception:
            pass

        mapping = {
            "albedo": (["Diffuse", "diffuse"], "albedo", 82, "RGB"),
            "normal": (["nor_gl", "Normal"], "normal", 86, "RGB"),
            "roughness": (["Rough", "roughness"], "roughness", 82, "L"),
        }

        for ch in want_channels:
            keys, suffix, qual, mode = mapping[ch]
            url = pick_channel_url(files_json, keys, res="1k")
            if not url:
                raise RuntimeError(f"Missing channel {ch} in {asset_id}")
            raw = download_bytes(url)
            with Image.open(io.BytesIO(raw)) as im:
                im = to_8bit_pil(im, "RGB" if mode == "RGB" else "L")
                if mode == "L" and im.mode != "RGB":
                    im = im.convert("RGB")
                if max(im.size) > max_dim:
                    im = im.resize((max_dim, max_dim), Image.Resampling.LANCZOS)
                out_path = SCANS_DIR / f"{prefix}_{suffix}.webp"
                nbytes = save_webp(im, out_path, quality=qual)
                meta["files"][ch] = {"path": str(out_path.relative_to(ROOT)), "bytes": nbytes, "url": url}
        return meta
    except Exception as exc:
        print(f"[warn] Poly Haven {asset_id} failed ({exc}); using procedural fallback for {prefix}.", file=sys.stderr)
        meta["fallback"] = True
        meta["source"] = f"procedural-fallback (intended: https://polyhaven.com/a/{asset_id})"
        fb_bytes = generate_procedural_scan_fallback(prefix, size=min(max_dim, 512), seed=abs(hash(prefix)) % 9999)
        for ch, nbytes in fb_bytes.items():
            meta["files"][ch] = {"path": f"public/textures/scans/{prefix}_{ch}.webp", "bytes": nbytes, "url": "procedural"}
        return meta


def fetch_puresky_hdri(asset_id: str = "table_mountain_1_puresky", max_bytes: int = 3_000_000) -> dict[str, Any]:
    out_path = HDRI_DIR / "puresky_2k.hdr"
    HDRI_DIR.mkdir(parents=True, exist_ok=True)
    meta: dict[str, Any] = {
        "asset_id": asset_id,
        "source": f"https://polyhaven.com/a/{asset_id}",
        "license": "CC0 1.0",
        "authors": [],
        "path": str(out_path.relative_to(ROOT)),
        "bytes": 0,
        "resolution": "",
    }
    files_json = fetch_json(f"{API_BASE}/files/{asset_id}")
    try:
        info_json = fetch_json(f"{API_BASE}/info/{asset_id}")
        authors = info_json.get("authors") or {}
        meta["authors"] = list(authors.keys()) if isinstance(authors, dict) else [str(a) for a in authors]
    except Exception:
        pass

    hdri_node = files_json.get("hdri", {})
    # Prefer 2k if <= max_bytes, otherwise 1k so bundle stays lean (< 3 MB)
    chosen = None
    for res in ("2k", "1k"):
        entry = hdri_node.get(res, {}).get("hdr")
        if not entry:
            continue
        size_est = int(entry.get("size", 0))
        if size_est and size_est <= max_bytes:
            chosen = (res, entry["url"], size_est)
            break
    if chosen is None:
        entry = hdri_node.get("1k", {}).get("hdr")
        if not entry:
            raise RuntimeError(f"No 1k/2k HDR found for {asset_id}")
        chosen = ("1k", entry["url"], int(entry.get("size", 0)))

    res, url, _ = chosen
    raw = download_bytes(url, timeout=45.0)
    out_path.write_bytes(raw)
    meta["bytes"] = len(raw)
    meta["resolution"] = res
    meta["url"] = url
    return meta


def try_fetch_optional_fabric_or_metal(candidates: list[str], prefix: str, want_res: int = 512) -> dict[str, Any] | None:
    """Try Poly Haven candidates; return None if none exist with nor_gl+Rough."""
    for asset_id in candidates:
        try:
            r = SESSION.get(f"{API_BASE}/files/{asset_id}", timeout=8.0)
            if r.status_code != 200:
                continue
            files_json = r.json()
            n_url = pick_channel_url(files_json, ["nor_gl", "Normal"], res="1k")
            r_url = pick_channel_url(files_json, ["Rough", "roughness"], res="1k")
            if not n_url or not r_url:
                continue
            meta: dict[str, Any] = {
                "asset_id": asset_id,
                "prefix": prefix,
                "source": f"https://polyhaven.com/a/{asset_id}",
                "license": "CC0 1.0",
                "authors": [],
                "files": {},
                "fallback": False,
            }
            try:
                info_json = fetch_json(f"{API_BASE}/info/{asset_id}")
                authors = info_json.get("authors") or {}
                meta["authors"] = list(authors.keys()) if isinstance(authors, dict) else [str(a) for a in authors]
            except Exception:
                pass
            for ch, url, qual, mode in (("normal", n_url, 86, "RGB"), ("roughness", r_url, 82, "L")):
                raw = download_bytes(url)
                with Image.open(io.BytesIO(raw)) as im:
                    im = to_8bit_pil(im, "RGB" if mode == "RGB" else "L")
                    if mode == "L" and im.mode != "RGB":
                        im = im.convert("RGB")
                    if max(im.size) > want_res:
                        im = im.resize((want_res, want_res), Image.Resampling.LANCZOS)
                    out_path = SCANS_DIR / f"{prefix}_{ch}.webp"
                    nb = save_webp(im, out_path, quality=qual)
                    meta["files"][ch] = {"path": str(out_path.relative_to(ROOT)), "bytes": nb, "url": url}
            return meta
        except Exception:
            continue
    return None


def rebuild_travertine_normal() -> dict[str, int]:
    """Replace the flat 1.9 KB public/textures/travertine_normal.webp with crisp
    OpenGL normal data combining travertine bedding pores (from travertine_albedo.webp)
    with real CC0 granite_tile_03 mineral micro-grain normal relief.
    """
    tr_alb_path = TEX_DIR / "travertine_albedo.webp"
    gr_norm_path = SCANS_DIR / "granite_tile_normal.webp"
    size = 1024

    # 1. Travertine bedding/pore height from existing albedo luminance
    with Image.open(tr_alb_path) as im:
        lum = np.asarray(im.convert("L").resize((size, size), Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
    # Gentle multi-scale smooth to suppress JPEG/WebP block artifacts while keeping stone veins
    lum_soft = np.asarray(
        Image.fromarray((lum * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=0.8)),
        dtype=np.float32,
    ) / 255.0
    tr_norm_rgb = height_to_normal_gl(lum_soft, strength=6.2).astype(np.float32) / 255.0 * 2.0 - 1.0

    # 2. Blend subtle tangent-space detail from real CC0 granite_tile_03 normal map
    with Image.open(gr_norm_path) as im:
        gr_n = np.asarray(im.convert("RGB").resize((size, size), Image.Resampling.LANCZOS), dtype=np.float32) / 255.0 * 2.0 - 1.0

    # RNM-style lightweight detail blend (mostly travertine pores + crisp granite mineral tooth)
    bx = tr_norm_rgb[:, :, 0] * 0.78 + gr_n[:, :, 0] * 0.36
    by = tr_norm_rgb[:, :, 1] * 0.78 + gr_n[:, :, 1] * 0.36
    bz = np.clip(tr_norm_rgb[:, :, 2] * 0.78 + gr_n[:, :, 2] * 0.22, 0.25, 1.0)
    inv_len = 1.0 / np.sqrt(bx * bx + by * by + bz * bz + 1e-8)
    final_rgb = np.stack([bx * inv_len * 0.5 + 0.5, by * inv_len * 0.5 + 0.5, bz * inv_len * 0.5 + 0.5], axis=-1)
    u8 = np.clip(final_rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    out_path = TEX_DIR / "travertine_normal.webp"
    nb = save_webp(Image.fromarray(u8, mode="RGB"), out_path, quality=92)
    return {"bytes": nb, "std_r": round(float(u8[:, :, 0].std()), 2), "std_g": round(float(u8[:, :, 1].std()), 2)}


# ---------------------------------------------------------------------------
# High-res feathered botanical alpha atlases (alphaToCoverage-ready)
# ---------------------------------------------------------------------------

def draw_tapered_curve(
    draw: ImageDraw.ImageDraw,
    ctrl_pts: list[tuple[float, float]],
    w_start: float,
    w_end: float,
    fill: tuple[int, int, int, int],
    samples: int = 80,
) -> list[tuple[float, float]]:
    """Sample a smooth piecewise quadratic polyline and draw seamless rounded strokes."""
    n = len(ctrl_pts)
    pts: list[tuple[float, float]] = []
    for k in range(samples):
        u = k / max(samples - 1, 1) * (n - 1)
        i = min(int(u), n - 2)
        t = u - i
        p0 = ctrl_pts[max(0, i - 1)]
        p1 = ctrl_pts[i]
        p2 = ctrl_pts[i + 1]
        p3 = ctrl_pts[min(n - 1, i + 2)]
        t2, t3 = t * t, t * t * t
        # Catmull-Rom spline
        x = 0.5 * (
            (2 * p1[0])
            + (-p0[0] + p2[0]) * t
            + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
            + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
        )
        y = 0.5 * (
            (2 * p1[1])
            + (-p0[1] + p2[1]) * t
            + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
            + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
        )
        pts.append((x, y))
    for k, (x, y) in enumerate(pts):
        t = k / max(len(pts) - 1, 1)
        r = (w_start * (1.0 - t) + w_end * t) * 0.5
        if k > 0:
            px, py = pts[k - 1]
            draw.line([(px, py), (x, y)], fill=fill, width=max(1, int(r * 2.0)))
        draw.ellipse((x - r, y - r, x + r, y + r), fill=fill)
    return pts


def draw_curved_leaf(
    draw: ImageDraw.ImageDraw,
    x0: float,
    y0: float,
    angle: float,
    length: float,
    width: float,
    curve: float,
    fill: tuple[int, int, int, int],
    vein_fill: tuple[int, int, int, int],
) -> None:
    """Draw a slender organic curved lanceolate willow leaf ribbon."""
    dx, dy = math.sin(angle), math.cos(angle)
    nx, ny = dy, -dx
    left: list[tuple[float, float]] = []
    right: list[tuple[float, float]] = []
    mid: list[tuple[float, float]] = []
    segs = 8
    for i in range(segs + 1):
        t = i / segs
        bend = curve * t * t * length
        mx = x0 + dx * (t * length) + nx * bend
        my = y0 + dy * (t * length) + ny * bend
        # Tapered willow profile: widest near t=0.28, sharp graceful tip at t=1
        w = width * math.sin(math.pow(t, 0.72) * math.pi)
        mid.append((mx, my))
        left.append((mx + nx * w, my + ny * w))
        right.append((mx - nx * w, my - ny * w))
    poly = left + right[::-1]
    draw.polygon(poly, fill=fill)
    draw.line(mid[:-1], fill=vein_fill, width=max(1, int(width * 0.16)))


def generate_wisteria_cluster() -> int:
    """Painterly cascading Monet wisteria panicle cluster (512x1024 RGBA)."""
    W, H = 512, 1024
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(7001)

    raceme_specs = [
        (96, 650, 56, -15),
        (162, 855, 70, -9),
        (228, 965, 84, 5),
        (298, 915, 78, 12),
        (364, 795, 68, 16),
        (424, 595, 52, 20),
        (262, 740, 64, -12),
    ]

    # Soft sage canopy leaves anchoring top edge
    for _ in range(56):
        lx = rng.uniform(44, 466) * S
        ly = rng.uniform(6, 160) * S
        ang = rng.uniform(-1.05, 1.05)
        ll = rng.uniform(52, 92) * S
        lw = rng.uniform(13, 22) * S
        curve = rng.uniform(-0.18, 0.18)
        g = int(rng.uniform(96, 144))
        r = int(g * rng.uniform(0.56, 0.72))
        b = int(g * rng.uniform(0.42, 0.56))
        draw_curved_leaf(draw, lx, ly, ang, ll, lw, curve, (r, g, b, 238), (min(255, r + 24), min(255, g + 28), min(255, b + 16), 190))

    # Slender winding raceme stems
    for xt, length, _, sway in raceme_specs:
        ctrl = [(xt * S, 10 * S)]
        for t in (0.28, 0.58, 0.84, 1.0):
            ctrl.append(((xt + sway * math.sin(t * 2.5)) * S, (24 + t * length) * S))
        draw_tapered_curve(draw, ctrl, 5.5 * S, 1.6 * S, (82, 106, 62, 220), samples=42)

    # Painterly multi-petal papilionaceous pea-blossoms (shadow core -> lavender -> pearl tips)
    for xt, length, wt, sway in raceme_specs:
        n_flowers = int(length / 8.8)
        for i in range(n_flowers):
            t = i / max(n_flowers - 1, 1)
            spread = wt * (1.0 - 0.82 * (t ** 1.18)) * (0.55 + 0.45 * rng.random())
            cx = (xt + sway * math.sin(t * 2.5) + rng.normal(0.0, spread * 0.46)) * S
            cy = (30 + t * (length - 20) + rng.uniform(-8, 8)) * S
            scale = rng.uniform(0.82, 1.24) * (1.0 - 0.34 * t) * S
            tilt = rng.uniform(-0.42, 0.42)

            # Soft painterly bloom depth (royal indigo-violet crown -> lilac-cream tips)
            v = float(np.clip(t + rng.uniform(-0.16, 0.16), 0.0, 1.0))
            cr = int(np.clip(82 + v * 150 + rng.uniform(-14, 14), 56, 246))
            cg = int(np.clip(62 + v * 156 + rng.uniform(-12, 12), 40, 238))
            cb = int(np.clip(146 + v * 96 + rng.uniform(-10, 10), 116, 252))
            ca = int(np.clip(236 - 42 * (t ** 1.8), 165, 248))

            # Two drooping lateral wing petals + upper curved banner petal (distinct floral silhouette)
            wing_r = (11.5 * scale, 18.0 * scale)
            for side in (-1, 1):
                wx = cx + side * 7.5 * scale + math.sin(tilt) * 4 * scale
                wy = cy + 6.5 * scale
                draw.ellipse(
                    (wx - wing_r[0], wy - wing_r[1] * 0.72, wx + wing_r[0], wy + wing_r[1]),
                    fill=(int(cr * 0.80), int(cg * 0.74), int(cb * 0.90), int(ca * 0.88)),
                )
            # Upper sunlit banner petal
            bx = cx - math.sin(tilt) * 3 * scale
            by = cy - 4.5 * scale
            brx, bry = 16.5 * scale, 13.5 * scale
            draw.ellipse(
                (bx - brx, by - bry, bx + brx, by + bry),
                fill=(min(255, cr + 22), min(255, cg + 20), min(255, cb + 16), ca),
            )
            # Delicate glowing pale throat dab
            if rng.random() < 0.72:
                tx, ty = bx + rng.uniform(-3, 3) * scale, by + rng.uniform(-2, 3) * scale
                tr = 6.2 * scale
                draw.ellipse(
                    (tx - tr, ty - tr * 0.8, tx + tr, ty + tr * 0.8),
                    fill=(min(255, cr + 52), min(255, cg + 48), min(255, cb + 32), int(ca * 0.72)),
                )

    img = img.resize((W, H), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.uint8).copy()
    # Gentle impressionist soft-alpha feather for seamless alphaToCoverage blending
    a_img = Image.fromarray(arr[:, :, 3], mode="L").filter(ImageFilter.GaussianBlur(radius=1.1))
    arr[:, :, 3] = np.asarray(a_img, dtype=np.uint8)
    arr = bleed_rgb_into_alpha(arr, iterations=14)
    return save_webp(Image.fromarray(arr, mode="RGBA"), BOTANICAL_DIR / "wisteria_cluster.webp", quality=88)


def generate_willow_frond() -> int:
    """Airy curved weeping willow frond curtain (512x1024 RGBA)."""
    W, H = 512, 1024
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(7002)

    strands = [
        (64, 770, -14, 0.90),
        (132, 928, 12, 1.02),
        (208, 990, -16, 1.06),
        (284, 956, 14, 1.00),
        (356, 892, 20, 0.94),
        (422, 774, -10, 0.88),
        (462, 640, -18, 0.80),
    ]

    for x0, length, sway, leaf_scale in strands:
        ctrl = []
        for t in (0.0, 0.25, 0.55, 0.82, 1.0):
            ctrl.append(((x0 + sway * math.sin(t * 2.6 + x0 * 0.03)) * S, (6 + t * length) * S))
        spine = draw_tapered_curve(draw, ctrl, 4.4 * S, 1.4 * S, (92, 104, 52, 232), samples=64)

        n_leaves = int(length / 18)
        for i in range(n_leaves):
            t = i / max(n_leaves - 1, 1)
            idx = min(int(t * (len(spine) - 1)), len(spine) - 1)
            sx, sy = spine[idx]
            side = -1 if i % 2 == 0 else 1

            ang = side * rng.uniform(0.24, 0.62) * (1.0 - 0.38 * t)
            ll = rng.uniform(62, 108) * leaf_scale * (1.0 - 0.26 * (t ** 1.4)) * S
            lw = rng.uniform(7.5, 11.8) * leaf_scale * S
            # Natural outward-then-downward graceful arc curve
            curve = -side * rng.uniform(0.14, 0.30)

            sun = float(np.clip(0.22 + 0.68 * t + rng.uniform(-0.18, 0.18), 0.0, 1.0))
            cr = int(74 + sun * 94)
            cg = int(106 + sun * 82)
            cb = int(46 + sun * 50)
            draw_curved_leaf(
                draw, sx, sy, ang, ll, lw, curve,
                (cr, cg, cb, 246),
                (min(255, cr + 34), min(255, cg + 34), min(255, cb + 24), 205),
            )

    img = img.resize((W, H), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.uint8).copy()
    a_img = Image.fromarray(arr[:, :, 3], mode="L").filter(ImageFilter.GaussianBlur(radius=0.85))
    arr[:, :, 3] = np.asarray(a_img, dtype=np.uint8)
    arr = bleed_rgb_into_alpha(arr, iterations=14)
    return save_webp(Image.fromarray(arr, mode="RGBA"), BOTANICAL_DIR / "willow_frond.webp", quality=88)


def generate_ukiyoe_pine_bough() -> int:
    """Crisp Hokusai ukiyo-e Japanese black pine bough extending from left (1024x512 RGBA)."""
    W, H = 1024, 512
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    rng = np.random.default_rng(7004)

    # Smooth continuous spline-tapered gnarled bark bough (zero segmented joints)
    bough_ctrl = [
        (-16 * S, 316 * S),
        (95 * S, 294 * S),
        (215 * S, 322 * S),
        (345 * S, 286 * S),
        (485 * S, 258 * S),
        (615 * S, 274 * S),
        (745 * S, 236 * S),
        (885 * S, 226 * S),
    ]
    spine = draw_tapered_curve(draw, bough_ctrl, 36 * S, 8.5 * S, (44, 34, 28, 254), samples=120)
    # Warm sunlit woodblock bark highlight crest along top edge
    hi_ctrl = [(x, y - 6 * S) for (x, y) in bough_ctrl]
    draw_tapered_curve(draw, hi_ctrl, 9 * S, 2.5 * S, (90, 72, 58, 210), samples=96)

    # Sculpted cloud-like pine pads connected by smooth tapered twigs
    pads = [
        (165, 222, 122, 62, 10),
        (325, 200, 142, 70, 12),
        (480, 178, 152, 74, 13),
        (642, 168, 142, 68, 12),
        (792, 164, 124, 60, 10),
        (898, 196, 98, 48, 8),
        (422, 248, 112, 50, 9),
        (718, 228, 106, 48, 9),
    ]
    for cx, cy, rx, ry, _ in pads:
        bx, by = min(spine, key=lambda p: abs(p[0] - cx * S))
        mid_x = (bx + cx * S) * 0.5 + rng.uniform(-16, 16) * S
        mid_y = (by + (cy + ry * 0.36) * S) * 0.5
        twig_ctrl = [(bx, by), (mid_x, mid_y), (cx * S, (cy + ry * 0.38) * S)]
        draw_tapered_curve(draw, twig_ctrl, 11 * S, 4.2 * S, (48, 36, 30, 252), samples=36)

    # Layered Hokusai pine needle clusters: dense dark base fans -> emerald mid -> warm sunlit crest
    for cx, cy, rx, ry, n_fans in pads:
        # Back-layer deep Prussian-pine needles (organic irregular silhouette, zero flat ellipse saucer)
        for fi in range(n_fans):
            fx = (cx + rng.uniform(-rx * 0.60, rx * 0.60)) * S
            fy = (cy + rng.uniform(-ry * 0.14, ry * 0.48)) * S
            fan_len = rng.uniform(54, 88) * S
            for ni in range(18):
                t = ni / 17.0
                ang = math.radians(-166 + t * 152 + rng.uniform(-3.0, 3.0))
                nl = fan_len * (0.72 + 0.28 * math.sin(t * math.pi)) * rng.uniform(0.84, 1.12)
                ex = fx + math.cos(ang) * nl
                ey = fy + math.sin(ang) * nl
                draw.line([(fx, fy), (ex, ey)], fill=(20, 40, 31, 240), width=max(2, int(3.4 * S)))
        for fi in range(n_fans):
            fx = (cx + rng.uniform(-rx * 0.58, rx * 0.58)) * S
            fy = (cy + rng.uniform(-ry * 0.22, ry * 0.44)) * S
            fan_len = rng.uniform(50, 84) * S
            for ni in range(21):
                t = ni / 20.0
                ang = math.radians(-158 + t * 136 + rng.uniform(-2.6, 2.6))
                nl = fan_len * (0.74 + 0.26 * math.sin(t * math.pi)) * rng.uniform(0.86, 1.08)
                ex = fx + math.cos(ang) * nl
                ey = fy + math.sin(ang) * nl
                shade = float(np.clip(0.24 + 0.56 * (1.0 - (fy / (H * S))) + rng.uniform(-0.14, 0.16), 0.0, 1.0))
                cr = int(26 + shade * 68)
                cg = int(54 + shade * 84)
                cb = int(42 + shade * 48)
                draw.line([(fx, fy), (ex, ey)], fill=(cr, cg, cb, 245), width=max(2, int(2.7 * S)))

            # Warm sunlit golden-sage upper crest needles
            for ni in range(8):
                t = ni / 7.0
                ang = math.radians(-130 + t * 80)
                nl = fan_len * rng.uniform(0.70, 0.94)
                ex = fx + math.cos(ang) * nl
                ey = fy + math.sin(ang) * nl
                draw.line([(fx, fy - 4 * S), (ex, ey - 3 * S)], fill=(112, 142, 90, 226), width=max(2, int(2.0 * S)))

    img = img.resize((W, H), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.uint8).copy()
    a_img = Image.fromarray(arr[:, :, 3], mode="L").filter(ImageFilter.GaussianBlur(radius=0.8))
    arr[:, :, 3] = np.asarray(a_img, dtype=np.uint8)
    arr = bleed_rgb_into_alpha(arr, iterations=14)
    return save_webp(Image.fromarray(arr, mode="RGBA"), BOTANICAL_DIR / "ukiyoe_pine_bough.webp", quality=88)


def generate_lily_pad_veined() -> int:
    """Painterly realistic veined Nymphaea lily pad with organic notch (512x512 RGBA)."""
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    cx = (xx - S * 0.5) / (S * 0.45)
    cy = (yy - S * 0.5) / (S * 0.45)
    r = np.sqrt(cx * cx + cy * cy)
    theta = np.arctan2(cy, cx)  # [-pi, pi]

    # Subtle undulating natural pad margin
    wobble = 0.022 * np.sin(theta * 5.0 + 0.4) + 0.015 * np.cos(theta * 9.0 - 0.8) + 0.009 * np.sin(theta * 14.0)
    radius = 0.94 + wobble

    # Classic crisp V-notch sinus opening toward +X (angle ~ 0)
    notch_ang = np.abs(theta)
    notch_half = 0.24 + 0.10 * np.exp(-r * 3.0)
    notch_edge = (notch_ang - notch_half) / 0.032

    outer_edge = (radius - r) / 0.035
    alpha = np.clip(outer_edge, 0.0, 1.0) * np.clip(notch_edge, 0.0, 1.0)
    # Round out center attachment point
    alpha = np.where(r < 0.045, np.maximum(alpha, np.clip((0.052 - r) / 0.022, 0.0, 1.0)), alpha)

    # Radial primary veins (22 veins) with slight organic curvature & secondary fork
    vein_wave = np.abs(np.sin((theta + 0.08 * r * np.sin(theta * 3.0)) * 11.0))
    primary_vein = np.exp(-((vein_wave / 0.065) ** 2)) * np.clip(1.0 - r * 0.55, 0.25, 1.0)
    fork_wave = np.abs(np.sin((theta + 0.14 * r) * 22.0))
    secondary_vein = np.exp(-((fork_wave / 0.085) ** 2)) * np.clip((r - 0.36) * 2.1, 0.0, 0.65)
    vein = np.clip(primary_vein * 0.85 + secondary_vein * 0.50, 0.0, 1.0)

    # Organic chlorophyll mottling
    mottle = periodic_fbm(S, [(4.0, 0.35), (14.0, 0.40), (34.0, 0.25)], seed=7003)

    # Base botanical green: deep jade interior -> warm sunlit olive rim -> subtle bronze edge blush
    t_rim = np.clip(r / radius, 0.0, 1.0)
    blush = np.clip((t_rim - 0.78) / 0.22, 0.0, 1.0) ** 1.4
    cr = 38.0 + 52.0 * t_rim + 32.0 * mottle + 42.0 * blush + 44.0 * vein
    cg = 82.0 + 58.0 * t_rim + 28.0 * mottle - 18.0 * blush + 42.0 * vein
    cb = 42.0 + 18.0 * t_rim + 12.0 * mottle + 10.0 * blush + 22.0 * vein

    # Slight warm center dimple highlight
    center_dot = np.exp(-((r / 0.065) ** 2))
    cr = cr + 56.0 * center_dot
    cg = cg + 48.0 * center_dot
    cb = cb + 14.0 * center_dot

    rgba = np.stack([cr, cg, cb, alpha * 255.0], axis=-1)
    rgba = np.clip(rgba, 0, 255).astype(np.uint8)
    rgba = bleed_rgb_into_alpha(rgba, iterations=16)
    return save_webp(Image.fromarray(rgba, mode="RGBA"), BOTANICAL_DIR / "lily_pad_veined.webp", quality=90)


def main() -> int:
    t0 = time.time()
    SCANS_DIR.mkdir(parents=True, exist_ok=True)
    BOTANICAL_DIR.mkdir(parents=True, exist_ok=True)
    HDRI_DIR.mkdir(parents=True, exist_ok=True)

    manifest: dict[str, Any] = {"scans": [], "hdri": None, "botanical": {}, "travertine_repair": {}}

    # 1. Fetch primary CC0 scans from Poly Haven in parallel
    scan_jobs = [
        ("concrete_wall_009", "concrete_wall", ("albedo", "normal", "roughness"), 1024),
        ("granite_tile_03", "granite_tile", ("albedo", "normal", "roughness"), 1024),
        ("leafy_grass", "leafy_grass", ("albedo", "normal"), 1024),
        ("asphalt_floor", "lunar_gravel", ("albedo", "normal", "roughness"), 1024),
    ]
    print("Fetching CC0 PBR scans from Poly Haven API...")
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(fetch_polyhaven_scan, *job) for job in scan_jobs]
        for fut in as_completed(futs):
            res = fut.result()
            manifest["scans"].append(res)
            tag = "FALLBACK" if res["fallback"] else "CC0"
            print(f"  [{tag}] {res['prefix']} <- {res['asset_id']} (authors={res['authors']})")

    # 2. Fetch or procedurally generate fabric_wool & metal_wear (512px micro-detail)
    fab_res = try_fetch_optional_fabric_or_metal(
        ["wool_boucle", "fabric_pattern_07", "rough_linen", "denim_fabric"],
        "fabric_wool",
        want_res=512,
    )
    if fab_res:
        manifest["scans"].append(fab_res)
        print(f"  [CC0] fabric_wool <- {fab_res['asset_id']} (authors={fab_res['authors']})")
    else:
        fb = generate_fabric_wool(512)
        manifest["scans"].append({
            "asset_id": "procedural_twill_wool",
            "prefix": "fabric_wool",
            "source": "scripts/fetch_cc0_scans.py (procedural 2x2 twill wool)",
            "license": "CC0 / repo-generated",
            "authors": ["BABEL procedural pipeline"],
            "files": {k: {"path": f"public/textures/scans/fabric_wool_{k}.webp", "bytes": v} for k, v in fb.items()},
            "fallback": True,
        })
        print(f"  [PROC] fabric_wool 512px ({fb})")

    met_res = try_fetch_optional_fabric_or_metal(
        ["rusty_metal_02", "metal_plate_02", "blue_metal_plate", "corrugated_iron"],
        "metal_wear",
        want_res=512,
    )
    if met_res:
        manifest["scans"].append(met_res)
        print(f"  [CC0] metal_wear <- {met_res['asset_id']} (authors={met_res['authors']})")
    else:
        fb = generate_metal_wear(512)
        manifest["scans"].append({
            "asset_id": "procedural_hammered_metal",
            "prefix": "metal_wear",
            "source": "scripts/fetch_cc0_scans.py (procedural hammered/aged metal)",
            "license": "CC0 / repo-generated",
            "authors": ["BABEL procedural pipeline"],
            "files": {k: {"path": f"public/textures/scans/metal_wear_{k}.webp", "bytes": v} for k, v in fb.items()},
            "fallback": True,
        })
        print(f"  [PROC] metal_wear 512px ({fb})")

    # 3. Repair flat travertine_normal.webp using real stone bedding + granite micro-grain
    tr_stats = rebuild_travertine_normal()
    manifest["travertine_repair"] = tr_stats
    print(f"  [REPAIR] public/textures/travertine_normal.webp -> {tr_stats}")

    # 4. Fetch pure sky HDRI (< 3 MB)
    try:
        hdri_meta = fetch_puresky_hdri("table_mountain_1_puresky", max_bytes=3_000_000)
        manifest["hdri"] = hdri_meta
        print(f"  [CC0 HDRI] {hdri_meta['path']} ({hdri_meta['resolution']}, {hdri_meta['bytes']/1024:.1f} KB, authors={hdri_meta['authors']})")
    except Exception as exc:
        print(f"[warn] HDRI fetch failed: {exc}", file=sys.stderr)

    # 5. Generate feathered RGBA botanical atlases (alphaToCoverage-ready)
    print("Generating feathered RGBA botanical atlases...")
    manifest["botanical"]["wisteria_cluster.webp"] = generate_wisteria_cluster()
    manifest["botanical"]["willow_frond.webp"] = generate_willow_frond()
    manifest["botanical"]["lily_pad_veined.webp"] = generate_lily_pad_veined()
    manifest["botanical"]["ukiyoe_pine_bough.webp"] = generate_ukiyoe_pine_bough()
    for name, nb in manifest["botanical"].items():
        print(f"  [BOTANICAL] public/textures/botanical/{name} ({nb/1024:.1f} KB)")

    # Print JSON summary line for REFERENCES_CC0.md generation
    out_summary = ROOT / "scripts" / ".cc0_manifest.json"
    out_summary.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nDone in {time.time() - t0:.1f}s. Manifest written to {out_summary}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
