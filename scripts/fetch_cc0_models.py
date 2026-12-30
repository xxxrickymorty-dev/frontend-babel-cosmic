#!/usr/bin/env python3
"""Fetch real CC0 1.0 3D models & terrain PBR textures (zero Blender needed):
1. 3DAssets.dev MCP -> direct cdn.3dassets.dev .glb (CC0 1.0)
2. Poly Haven API (1k gltf + .bin + textures resized to 512px JPEG) -> packed self-contained .glb (CC0 1.0)
3. ambientCG API v2 (1K-JPG zip -> 1024px WebP) -> public/textures/terrain/* (CC0 1.0)
4. Multi-octave periodic OpenGL dual-flow water normals (512px WebP via NumPy FFT)

Validates every GLB header (b'glTF', version 2, exact byte length) and prints a
complete JSON/markdown inventory with triangle counts, bounding boxes, and file sizes.
"""

from __future__ import annotations

import io
import json
import math
import struct
import sys
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "public" / "models" / "cc0"
TERRAIN_DIR = ROOT / "public" / "textures" / "terrain"

UA = "BABEL-CosmicLibrary-CC0Fetcher/1.0 (+CC0)"
MCP_URL = "https://3dassets.dev/mcp"

# ---------------------------------------------------------------------------
# Asset Manifests
# ---------------------------------------------------------------------------

THREE_D_ASSETS: list[tuple[str, str]] = [
    # Trees & botanicals
    ("willow_mature.glb", "temperate-forest-ecology-white-willow-mature-7dfd213b"),
    ("willow_dense.glb", "dense-temperate-forest-flora-willow-mature-0548d882"),
    ("cherry_blossom.glb", "temperate-forest-ecology-wild-cherry-in-blossom-983af861"),
    ("scots_pine.glb", "temperate-forest-ecology-scots-pine-mature-818bd1b5"),
    ("alpine_spruce.glb", "alpine-and-arctic-biomes-alpine-spruce-573fdddd"),
    ("snow_spruce.glb", "alpine-and-arctic-biomes-snow-laden-spruce-c5a1a02a"),
    ("snow_boulder.glb", "alpine-and-arctic-biomes-snow-boulder-8a2d3ed9"),
    ("dwarf_pine.glb", "alpine-and-arctic-biomes-dwarf-mountain-pine-a9bf34c9"),
    ("palm_tall.glb", "tropical-island-ecology-coconut-palm-tall-7b181376"),
    ("palm_young.glb", "tropical-island-ecology-coconut-palm-young-20e8a037"),
    ("lily_pads_3d.glb", "quiet-lake-fishing-lily-pads-b998ba2d"),
    # Cliffs, rocks & terrain modules
    ("cliff_face.glb", "lighthouse-and-rocky-coast-cliff-face-module-7c597253"),
    ("cliff_top_grass.glb", "lighthouse-and-rocky-coast-cliff-top-grass-module-05e7110d"),
    ("cliff_eroded.glb", "bellroot-fen-floodward-marches-seasonal-flood-scar-cli-70cf6c5a"),
    ("coast_boulder.glb", "lighthouse-and-rocky-coast-boulder-small-528ea98b"),
    # Architecture & landmarks
    ("keepers_cottage.glb", "lighthouse-and-rocky-coast-keepers-cottage-849682a8"),
    ("keepers_outbuilding.glb", "lighthouse-and-rocky-coast-keepers-outbuilding-642d212f"),
    ("coast_garden_wall.glb", "lighthouse-and-rocky-coast-garden-wall-module-d55de559"),
    ("japan_arched_bridge.glb", "feudal-japan-castle-town-arched-garden-bridge-4e4fd5f3"),
    ("china_pavilion.glb", "imperial-china-palace-and-garden-water-pavilion-477e41ba"),
    ("china_stone_bridge.glb", "imperial-china-palace-and-garden-arched-stone-bridge-f54cac4b"),
    ("colonial_building.glb", "pirate-port-and-tall-ships-colonial-shuttered-wall-b82e360f"),
    ("stone_quay.glb", "pirate-port-and-tall-ships-stone-quay-section-338070a0"),
    ("greek_ruin_brazier.glb", "mythic-underworld-and-olympus-ember-brazier-c636d069"),
    ("greek_well.glb", "mythic-underworld-and-olympus-offering-well-fa16092c"),
    ("gothic_parapet.glb", "vampire-crypt-and-gothic-cathedral-gothic-parapet-d35ca801"),
]

# (local_filename, polyhaven_asset_id, tex_max_dim, jpeg_quality)
POLY_HAVEN_MODELS: list[tuple[str, str, int, int]] = [
    ("moon_rock_01.glb", "moon_rock_01", 512, 82),
    ("moon_rock_03.glb", "moon_rock_03", 512, 82),
    ("ph_fern_02.glb", "fern_02", 512, 82),
    ("ph_street_lamp_01.glb", "street_lamp_01", 512, 82),
    ("ph_rock_moss_01.glb", "rock_moss_set_01", 512, 78),
]

# (local_prefix, preferred_ambientcg_id, fallback_ids)
AMBIENTCG_TEXTURES: list[tuple[str, str, list[str]]] = [
    ("snow", "Snow014", ["Snow015", "Snow013", "Snow010A"]),
    ("cliff_rock", "Rock030", ["Rock058", "Rock064", "Rock029"]),
    ("moss_ground", "Moss002", ["Ground037", "Moss001", "Grass007"]),
]


# ---------------------------------------------------------------------------
# HTTP helpers
# ---------------------------------------------------------------------------

def http_get(url: str, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def http_get_json(url: str, timeout: int = 30) -> Any:
    return json.loads(http_get(url, timeout=timeout).decode("utf-8"))


def mcp_call(tool_name: str, arguments: dict[str, Any], req_id: int = 1) -> dict[str, Any]:
    payload = json.dumps({
        "jsonrpc": "2.0",
        "id": req_id,
        "method": "tools/call",
        "params": {"name": tool_name, "arguments": arguments},
    }).encode("utf-8")
    req = urllib.request.Request(
        MCP_URL,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "User-Agent": UA,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
    parsed: dict[str, Any] | None = None
    for line in raw.splitlines():
        if line.startswith("data:"):
            parsed = json.loads(line[5:].strip())
            break
    if parsed is None:
        parsed = json.loads(raw)
    result = parsed.get("result", {})
    if result.get("isError"):
        raise RuntimeError(f"MCP error for {tool_name}({arguments}): {result}")
    text = result.get("content", [{}])[0].get("text", "{}")
    return json.loads(text)


# ---------------------------------------------------------------------------
# GLB validation & stats extraction
# ---------------------------------------------------------------------------

def validate_and_inspect_glb(path: Path) -> dict[str, Any]:
    data = path.read_bytes()
    if len(data) < 28:
        raise ValueError(f"{path.name}: file too small ({len(data)} B)")
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError(f"{path.name}: invalid GLB magic {magic!r}")
    if version != 2:
        raise ValueError(f"{path.name}: unexpected glTF version {version}")
    if total_len != len(data):
        raise ValueError(f"{path.name}: length mismatch header={total_len} actual={len(data)}")

    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A:  # 'JSON'
        raise ValueError(f"{path.name}: first chunk is not JSON ({chunk_type:#x})")
    gltf = json.loads(data[20 : 20 + chunk_len].decode("utf-8"))

    accessors = gltf.get("accessors", [])
    meshes = gltf.get("meshes", [])
    tris = 0
    primitives = 0
    gmin = [math.inf, math.inf, math.inf]
    gmax = [-math.inf, -math.inf, -math.inf]

    for mesh in meshes:
        for prim in mesh.get("primitives", []):
            primitives += 1
            mode = prim.get("mode", 4)
            if mode == 4:
                if "indices" in prim:
                    cnt = accessors[prim["indices"]]["count"]
                    tris += cnt // 3
                elif "POSITION" in prim.get("attributes", {}):
                    cnt = accessors[prim["attributes"]["POSITION"]]["count"]
                    tris += cnt // 3
            pos_idx = prim.get("attributes", {}).get("POSITION")
            if pos_idx is not None:
                acc = accessors[pos_idx]
                pmin = acc.get("min")
                pmax = acc.get("max")
                if pmin and pmax and len(pmin) == 3 and len(pmax) == 3:
                    for k in range(3):
                        gmin[k] = min(gmin[k], float(pmin[k]))
                        gmax[k] = max(gmax[k], float(pmax[k]))

    bbox = None
    if math.isfinite(gmin[0]):
        bbox = [round(gmax[k] - gmin[k], 2) for k in range(3)]

    return {
        "file": path.name,
        "bytes": len(data),
        "kb": round(len(data) / 1024.0, 1),
        "meshes": len(meshes),
        "primitives": primitives,
        "materials": len(gltf.get("materials", [])),
        "textures": len(gltf.get("textures", [])),
        "images": len(gltf.get("images", [])),
        "triangles": tris,
        "raw_bbox_m": bbox,
    }


# ---------------------------------------------------------------------------
# 1. 3DAssets.dev downloader
# ---------------------------------------------------------------------------

def fetch_3dassets_one(filename: str, slug: str, force: bool = False) -> dict[str, Any]:
    out = MODELS_DIR / filename
    meta = mcp_call("get_asset", {"slug": slug})
    cdn_url = meta.get("cdnUrl")
    if not cdn_url:
        raise RuntimeError(f"No cdnUrl returned for {slug}")
    lic = meta.get("license", {}).get("slug", "unknown")
    stats_api = meta.get("stats", {})
    title = meta.get("title", slug)

    if not out.exists() or force or out.stat().st_size < 1024:
        blob = http_get(cdn_url, timeout=90)
        if blob[:4] != b"glTF":
            raise RuntimeError(f"{filename} from {cdn_url} is not a valid GLB")
        out.write_bytes(blob)

    info = validate_and_inspect_glb(out)
    # Prefer API world-space boundingBox if available (accounts for node transforms)
    api_bb = stats_api.get("boundingBox")
    if api_bb and "min" in api_bb and "max" in api_bb:
        info["world_bbox_m"] = [
            round(float(api_bb["max"][k]) - float(api_bb["min"][k]), 2) for k in range(3)
        ]
    else:
        info["world_bbox_m"] = info["raw_bbox_m"]
    info["source"] = "3dassets.dev"
    info["slug"] = slug
    info["title"] = title
    info["license"] = lic
    info["url"] = meta.get("url", f"https://3dassets.dev/assets/{slug}")
    return info


# ---------------------------------------------------------------------------
# 2. Poly Haven 1k GLTF -> single self-contained GLB packer
# ---------------------------------------------------------------------------

def _pad4(buf: bytearray, pad_byte: bytes = b"\x00") -> None:
    rem = len(buf) % 4
    if rem:
        buf.extend(pad_byte * (4 - rem))


def _reencode_image(raw: bytes, max_dim: int, quality: int, keep_alpha: bool) -> tuple[bytes, str]:
    img = Image.open(io.BytesIO(raw))
    has_alpha = keep_alpha and (
        img.mode in ("RGBA", "LA")
        or (img.mode == "P" and "transparency" in img.info)
    )
    if has_alpha:
        rgba = img.convert("RGBA")
        # Check if alpha channel is actually non-opaque
        extrema = rgba.getextrema()[3]
        if extrema[0] < 250:
            if max(rgba.size) > max_dim:
                rgba.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            rgba.save(out, format="PNG", optimize=True)
            return out.getvalue(), "image/png"
    rgb = img.convert("RGB")
    if max(rgb.size) > max_dim:
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    rgb.save(out, format="JPEG", quality=quality, optimize=True, progressive=False)
    return out.getvalue(), "image/jpeg"


def _is_color_image_index(gltf: dict[str, Any], img_idx: int) -> bool:
    """Detect whether an image is used for alpha/baseColor vs linear data maps."""
    tex_indices = {
        i for i, t in enumerate(gltf.get("textures", [])) if t.get("source") == img_idx
    }
    for mat in gltf.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness", {})
        bc = pbr.get("baseColorTexture", {})
        if bc.get("index") in tex_indices:
            return True
    return False


def fetch_polyhaven_glb(
    filename: str,
    asset_id: str,
    max_dim: int = 512,
    jpeg_quality: int = 82,
    force: bool = False,
) -> dict[str, Any]:
    out = MODELS_DIR / filename
    files_meta = http_get_json(f"https://api.polyhaven.com/files/{asset_id}")
    asset_info = http_get_json(f"https://api.polyhaven.com/info/{asset_id}")
    authors = list(asset_info.get("authors", {}).keys())

    if out.exists() and not force and out.stat().st_size > 1024:
        info = validate_and_inspect_glb(out)
        info["world_bbox_m"] = info["raw_bbox_m"]
        info["source"] = "Poly Haven"
        info["slug"] = asset_id
        info["title"] = asset_info.get("name", asset_id)
        info["authors"] = authors
        info["license"] = "cc0-1.0"
        info["url"] = f"https://polyhaven.com/a/{asset_id}"
        return info

    gltf_entry = files_meta.get("gltf", {}).get("1k", {}).get("gltf")
    if not gltf_entry:
        raise RuntimeError(f"Poly Haven asset {asset_id} has no 1k gltf")

    gltf_url = gltf_entry["url"]
    gltf = json.loads(http_get(gltf_url, timeout=45).decode("utf-8"))
    includes: dict[str, Any] = gltf_entry.get("include", {})

    # Lookup helper by relative path or basename
    def find_include_url(uri: str) -> str:
        norm = uri.replace("\\", "/").lstrip("./")
        if norm in includes:
            return includes[norm]["url"]
        base = Path(norm).name
        for k, v in includes.items():
            if Path(k).name == base:
                return v["url"]
        raise KeyError(f"Include {uri!r} not found in Poly Haven {asset_id} includes={list(includes.keys())}")

    bin_buf = bytearray()
    buffers = gltf.get("buffers", [])
    if not buffers:
        raise RuntimeError(f"Poly Haven {asset_id}: no buffers in gltf")

    # Pack external .bin buffers sequentially (adjust bufferView byteOffsets if >1 buffer)
    buffer_offsets: list[int] = []
    for b in buffers:
        uri = b.get("uri", "")
        _pad4(bin_buf)
        offset = len(bin_buf)
        buffer_offsets.append(offset)
        raw_bin = http_get(find_include_url(uri), timeout=90)
        bin_buf.extend(raw_bin)
        _pad4(bin_buf)

    buffer_views = gltf.setdefault("bufferViews", [])
    for bv in buffer_views:
        bi = bv.get("buffer", 0)
        bv["byteOffset"] = bv.get("byteOffset", 0) + buffer_offsets[bi]
        bv["buffer"] = 0

    # Pack and compress embedded textures
    for img_idx, img_obj in enumerate(gltf.get("images", [])):
        uri = img_obj.get("uri")
        if not uri:
            continue
        raw_img = http_get(find_include_url(uri), timeout=60)
        keep_alpha = _is_color_image_index(gltf, img_idx)
        q = jpeg_quality
        # Use slightly tighter quality for normal/roughness maps to stay compact
        if not keep_alpha:
            q = max(72, jpeg_quality - 4)
        enc_bytes, mime = _reencode_image(raw_img, max_dim=max_dim, quality=q, keep_alpha=keep_alpha)
        _pad4(bin_buf)
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": len(bin_buf),
            "byteLength": len(enc_bytes),
        })
        bin_buf.extend(enc_bytes)
        _pad4(bin_buf)
        img_obj.pop("uri", None)
        img_obj["bufferView"] = bv_idx
        img_obj["mimeType"] = mime

    # Collapse to single internal GLB buffer
    gltf["buffers"] = [{"byteLength": len(bin_buf)}]
    # Clean unused extensions that point to external URIs if any
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    json_padded = bytearray(json_bytes)
    _pad4(json_padded, b" ")

    total_len = 12 + 8 + len(json_padded) + 8 + len(bin_buf)
    glb = bytearray()
    glb.extend(struct.pack("<4sII", b"glTF", 2, total_len))
    glb.extend(struct.pack("<II", len(json_padded), 0x4E4F534A))  # JSON
    glb.extend(json_padded)
    glb.extend(struct.pack("<II", len(bin_buf), 0x004E4942))  # BIN\x00
    glb.extend(bin_buf)

    out.write_bytes(bytes(glb))
    info = validate_and_inspect_glb(out)
    info["world_bbox_m"] = info["raw_bbox_m"]
    info["source"] = "Poly Haven"
    info["slug"] = asset_id
    info["title"] = asset_info.get("name", asset_id)
    info["authors"] = authors
    info["license"] = "cc0-1.0"
    info["url"] = f"https://polyhaven.com/a/{asset_id}"
    return info


# ---------------------------------------------------------------------------
# 3. ambientCG CC0 PBR Terrain Maps -> 1024px WebP
# ---------------------------------------------------------------------------

def _save_webp(img: Image.Image, path: Path, quality: int = 84) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="WEBP", quality=quality, method=6)
    return path.stat().st_size


def fetch_ambientcg_set(prefix: str, preferred_id: str, fallbacks: list[str], force: bool = False) -> dict[str, Any]:
    out_albedo = TERRAIN_DIR / f"{prefix}_albedo.webp"
    out_normal = TERRAIN_DIR / f"{prefix}_normal.webp"
    out_rough = TERRAIN_DIR / f"{prefix}_roughness.webp"

    candidates = [preferred_id] + fallbacks
    chosen_id = None
    zip_url = None
    for aid in candidates:
        data = http_get_json(f"https://ambientcg.com/api/v2/full_json?id={aid}&include=downloadData")
        found = data.get("foundAssets", [])
        if not found:
            continue
        dls = (
            found[0]
            .get("downloadFolders", {})
            .get("default", {})
            .get("downloadFiletypeCategories", {})
            .get("zip", {})
            .get("downloads", [])
        )
        for attr in ("1K-JPG", "1K-PNG"):
            match = [x["downloadLink"] for x in dls if x.get("attribute") == attr]
            if match:
                chosen_id = aid
                zip_url = match[0]
                break
        if zip_url:
            break

    if not zip_url or not chosen_id:
        raise RuntimeError(f"Could not find ambientCG 1K zip for {prefix} ({candidates})")

    if not force and out_albedo.exists() and out_normal.exists() and out_rough.exists():
        return {
            "prefix": prefix,
            "assetId": chosen_id,
            "source": "ambientCG",
            "url": f"https://ambientcg.com/view?id={chosen_id}",
            "license": "cc0-1.0",
            "sizes_kb": {
                "albedo": round(out_albedo.stat().st_size / 1024, 1),
                "normal": round(out_normal.stat().st_size / 1024, 1),
                "roughness": round(out_rough.stat().st_size / 1024, 1),
            },
        }

    raw_zip = http_get(zip_url, timeout=90)
    with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
        names = zf.namelist()

        def pick(suffixes: list[str]) -> str | None:
            for s in suffixes:
                for n in names:
                    if n.lower().endswith(s.lower()):
                        return n
            return None

        col_name = pick(["_Color.jpg", "_Color.png"])
        nrm_name = pick(["_NormalGL.jpg", "_NormalGL.png", "_NormalDX.jpg", "_NormalDX.png"])
        rgh_name = pick(["_Roughness.jpg", "_Roughness.png"])
        if not (col_name and nrm_name and rgh_name):
            raise RuntimeError(f"{chosen_id} zip missing maps: {names}")

        col_img = Image.open(io.BytesIO(zf.read(col_name))).convert("RGB")
        nrm_img = Image.open(io.BytesIO(zf.read(nrm_name))).convert("RGB")
        rgh_img = Image.open(io.BytesIO(zf.read(rgh_name))).convert("L").convert("RGB")

        # Flip green channel if we ever fell back to NormalDX
        if "_NormalDX" in nrm_name:
            arr = np.asarray(nrm_img, dtype=np.uint8).copy()
            arr[:, :, 1] = 255 - arr[:, :, 1]
            nrm_img = Image.fromarray(arr, mode="RGB")

        for im in (col_img, nrm_img, rgh_img):
            if im.size != (1024, 1024):
                im.thumbnail((1024, 1024), Image.Resampling.LANCZOS)

        s_a = _save_webp(col_img, out_albedo, quality=84)
        s_n = _save_webp(nrm_img, out_normal, quality=86)
        s_r = _save_webp(rgh_img, out_rough, quality=82)

    return {
        "prefix": prefix,
        "assetId": chosen_id,
        "source": "ambientCG",
        "url": f"https://ambientcg.com/view?id={chosen_id}",
        "license": "cc0-1.0",
        "sizes_kb": {
            "albedo": round(s_a / 1024, 1),
            "normal": round(s_n / 1024, 1),
            "roughness": round(s_r / 1024, 1),
        },
    }


# ---------------------------------------------------------------------------
# 4. Dual-flow seamless periodic OpenGL water normals (512px WebP via NumPy FFT)
# ---------------------------------------------------------------------------

def _periodic_wave_height(
    size: int,
    seed: int,
    octaves: list[tuple[float, float, float, float]],
) -> np.ndarray:
    """Build strictly periodic directional wave heightfield via FFT filtering.
    Each octave tuple: (wavelength_px, amplitude, angle_rad, anisotropy).
    """
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(size).astype(np.float32)[:, None]  # cycles/px
    fx = np.fft.fftfreq(size).astype(np.float32)[None, :]
    height = np.zeros((size, size), dtype=np.float32)

    for wl_px, amp, angle, aniso in octaves:
        raw = rng.standard_normal((size, size)).astype(np.float32)
        spec = np.fft.fft2(raw)
        ca, sa = math.cos(angle), math.sin(angle)
        u = fx * ca + fy * sa
        v = -fx * sa + fy * ca
        f0 = 1.0 / wl_px
        # Directional band-pass Gaussian ridge in frequency space
        sigma_u = f0 * 0.42
        sigma_v = f0 * (0.42 * aniso)
        band = np.exp(-0.5 * ((np.abs(u) - f0) / max(sigma_u, 1e-6)) ** 2) * np.exp(
            -0.5 * (v / max(sigma_v, 1e-6)) ** 2
        )
        wave = np.fft.ifft2(spec * band).real.astype(np.float32)
        std = float(np.std(wave))
        if std > 1e-8:
            wave = (wave / std) * amp
        # Slight trochoidal sharpening so wave crests are crisp, troughs broad
        wave = wave + 0.16 * amp * np.tanh(wave / max(amp, 1e-5))
        height += wave
    return height


def _height_to_opengl_normal_rgb(h: np.ndarray, strength: float) -> Image.Image:
    # Periodic central differences
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
    nx = -dx * strength
    ny = dy * strength  # OpenGL +Y up
    nz = np.ones_like(h, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack(
        [
            nx * inv_len * 0.5 + 0.5,
            ny * inv_len * 0.5 + 0.5,
            nz * inv_len * 0.5 + 0.5,
        ],
        axis=-1,
    )
    u8 = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(u8, mode="RGB")


def generate_water_normals(force: bool = False) -> list[dict[str, Any]]:
    out_a = TERRAIN_DIR / "water_normal_a.webp"
    out_b = TERRAIN_DIR / "water_normal_b.webp"
    if not force and out_a.exists() and out_b.exists():
        return [
            {"file": out_a.name, "kb": round(out_a.stat().st_size / 1024, 1)},
            {"file": out_b.name, "kb": round(out_b.stat().st_size / 1024, 1)},
        ]

    size = 512
    # Layer A: primary swells + mid chop
    h_a = _periodic_wave_height(
        size,
        seed=104729,
        octaves=[
            (128.0, 0.55, 0.35, 1.85),
            (64.0, 0.34, 0.92, 1.55),
            (32.0, 0.22, -0.45, 1.35),
            (16.0, 0.13, 1.25, 1.20),
            (8.0, 0.06, -1.10, 1.10),
        ],
    )
    # Layer B: cross-sea capillary ripples for interference breakup
    h_b = _periodic_wave_height(
        size,
        seed=224737,
        octaves=[
            (96.0, 0.44, -0.78, 1.75),
            (48.0, 0.32, 0.22, 1.45),
            (24.0, 0.20, 1.48, 1.30),
            (12.0, 0.12, -0.18, 1.18),
            (6.0, 0.06, 0.76, 1.05),
        ],
    )
    sa = _save_webp(_height_to_opengl_normal_rgb(h_a, strength=2.6), out_a, quality=88)
    sb = _save_webp(_height_to_opengl_normal_rgb(h_b, strength=2.8), out_b, quality=88)
    return [
        {"file": out_a.name, "kb": round(sa / 1024, 1)},
        {"file": out_b.name, "kb": round(sb / 1024, 1)},
    ]


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    force = "--force" in sys.argv
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    TERRAIN_DIR.mkdir(parents=True, exist_ok=True)

    model_results: list[dict[str, Any]] = []
    errors: list[str] = []

    print(f"Fetching {len(THREE_D_ASSETS)} 3DAssets.dev GLBs + {len(POLY_HAVEN_MODELS)} Poly Haven GLBs...")
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {}
        for fn, slug in THREE_D_ASSETS:
            futs[ex.submit(fetch_3dassets_one, fn, slug, force)] = fn
        for fn, pid, max_dim, q in POLY_HAVEN_MODELS:
            futs[ex.submit(fetch_polyhaven_glb, fn, pid, max_dim, q, force)] = fn

        for fut in as_completed(futs):
            fn = futs[fut]
            try:
                res = fut.result()
                model_results.append(res)
                bb = res.get("world_bbox_m")
                print(
                    f"  [OK] {fn:26s} {res['kb']:7.1f} KB | {res['triangles']:6d} tris | "
                    f"mat={res['materials']} img={res['images']} | bbox={bb} | {res['source']}"
                )
            except Exception as exc:
                errors.append(f"{fn}: {exc}")
                print(f"  [ERR] {fn}: {exc}", file=sys.stderr)

    print(f"\nFetching {len(AMBIENTCG_TEXTURES)} ambientCG 1K PBR terrain sets...")
    acg_results: list[dict[str, Any]] = []
    for prefix, pref_id, fbs in AMBIENTCG_TEXTURES:
        try:
            res = fetch_ambientcg_set(prefix, pref_id, fbs, force=force)
            acg_results.append(res)
            print(f"  [OK] {prefix:14s} -> {res['assetId']:10s} | {res['sizes_kb']}")
        except Exception as exc:
            errors.append(f"ambientCG:{prefix}: {exc}")
            print(f"  [ERR] ambientCG:{prefix}: {exc}", file=sys.stderr)

    print("\nGenerating dual-flow periodic OpenGL water normals...")
    water_res = generate_water_normals(force=force)
    for w in water_res:
        print(f"  [OK] {w['file']:22s} {w['kb']:6.1f} KB")

    model_results.sort(key=lambda r: r["file"])
    summary = {
        "models": model_results,
        "ambientcg": acg_results,
        "water_normals": water_res,
        "total_models_mb": round(sum(r["bytes"] for r in model_results) / (1024 * 1024), 2),
        "errors": errors,
    }
    report_path = MODELS_DIR / "_manifest.json"
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nSaved {len(model_results)} valid GLBs ({summary['total_models_mb']} MB total) -> {MODELS_DIR}")
    if errors:
        print(f"Completed with {len(errors)} error(s):", errors, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
