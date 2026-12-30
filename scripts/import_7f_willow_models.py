#!/usr/bin/env python3
"""Import & optimize user-downloaded Sketchfab CC-BY weeping willow GLBs for 07F
and fetch lightweight Poly Haven CC0 3D garden shrubs (shrub_03, shrub_04).

- willow.glb (evolveduk) -> public/models/cc0/sf_willow_evolveduk.glb
- willow_tree.glb (vervoortward, legacy KHR_materials_pbrSpecularGlossiness)
  -> converted to standard glTF 2.0 pbrMetallicRoughness + MASK alpha
  -> public/models/cc0/sf_willow_leaning.glb
- shrub_03, shrub_04 (Poly Haven CC0) -> public/models/cc0/ph_shrub_0{3,4}.glb
"""

from __future__ import annotations

import io
import json
import struct
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import fetch_cc0_models as fcm  # noqa: E402

DOWNLOADS = Path(r"C:\Users\damn\Downloads")
OUT_DIR = ROOT / "public" / "models" / "cc0"
MANIFEST_PATH = OUT_DIR / "_v10_manifest.json"


def pad4(buf: bytearray, fill: bytes = b"\x00") -> None:
    rem = len(buf) % 4
    if rem:
        buf.extend(fill * (4 - rem))


def bleed_rgb_into_alpha(rgba: np.ndarray, iterations: int = 12) -> np.ndarray:
    """Propagate visible leaf RGB into transparent pixels to prevent dark mip halos."""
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


def parse_glb(path: Path) -> tuple[dict[str, Any], bytes]:
    data = path.read_bytes()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"{path.name}: not a valid glTF 2.0 GLB")
    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != 0x4E4F534A:
        raise ValueError(f"{path.name}: missing JSON chunk")
    gltf = json.loads(data[20 : 20 + json_len].decode("utf-8"))
    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", data, bin_off)
    if bin_type != 0x004E4942:
        raise ValueError(f"{path.name}: missing BIN chunk")
    bin_data = data[bin_off + 8 : bin_off + 8 + bin_len]
    return gltf, bin_data


def write_glb(gltf: dict[str, Any], bin_buf: bytearray, out_path: Path) -> None:
    pad4(bin_buf, b"\x00")
    gltf["buffers"] = [{"byteLength": len(bin_buf)}]
    json_bytes = bytearray(json.dumps(gltf, separators=(",", ":")).encode("utf-8"))
    pad4(json_bytes, b" ")
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_buf)
    header = struct.pack("<4sII", b"glTF", 2, total_len)
    out_bytes = bytearray()
    out_bytes.extend(header)
    out_bytes.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
    out_bytes.extend(json_bytes)
    out_bytes.extend(struct.pack("<II", len(bin_buf), 0x004E4942))
    out_bytes.extend(bin_buf)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(out_bytes)


def reencode_embedded_images(
    gltf: dict[str, Any],
    old_bin: bytes,
    alpha_image_indices: set[int],
    max_dim: int = 1024,
    jpeg_quality: int = 84,
) -> bytearray:
    """Rebuild BIN chunk compactly with resized/re-encoded images while keeping all non-image bufferViews untouched."""
    buffer_views = gltf.get("bufferViews", [])
    images = gltf.get("images", [])
    img_bv_to_img_idx: dict[int, int] = {}
    for idx, im in enumerate(images):
        if "bufferView" in im:
            img_bv_to_img_idx[im["bufferView"]] = idx

    new_bin = bytearray()
    for bv_idx, bv in enumerate(buffer_views):
        old_off = bv.get("byteOffset", 0)
        old_len = bv["byteLength"]
        raw = old_bin[old_off : old_off + old_len]

        if bv_idx in img_bv_to_img_idx:
            img_idx = img_bv_to_img_idx[bv_idx]
            pil_img = Image.open(io.BytesIO(raw))
            has_alpha = False
            if img_idx in alpha_image_indices and (
                pil_img.mode in ("RGBA", "LA")
                or (pil_img.mode == "P" and "transparency" in pil_img.info)
            ):
                rgba = pil_img.convert("RGBA")
                a_min = rgba.getextrema()[3][0]
                if a_min < 250:
                    has_alpha = True
                    if max(rgba.size) > max_dim:
                        rgba.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                    bled = bleed_rgb_into_alpha(np.array(rgba), iterations=12)
                    buf = io.BytesIO()
                    Image.fromarray(bled, mode="RGBA").save(buf, format="PNG", optimize=True)
                    raw = buf.getvalue()
                    images[img_idx]["mimeType"] = "image/png"
                    print(f"    img[{img_idx}] alpha PNG {rgba.size} {old_len//1024}KB -> {len(raw)//1024}KB")
            if not has_alpha:
                rgb = pil_img.convert("RGB")
                if max(rgb.size) > max_dim:
                    rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                rgb.save(buf, format="JPEG", quality=jpeg_quality, optimize=True)
                raw = buf.getvalue()
                images[img_idx]["mimeType"] = "image/jpeg"
                print(f"    img[{img_idx}] opaque JPEG {rgb.size} {old_len//1024}KB -> {len(raw)//1024}KB")

        pad4(new_bin, b"\x00")
        bv["byteOffset"] = len(new_bin)
        bv["byteLength"] = len(raw)
        bv["buffer"] = 0
        new_bin.extend(raw)

    return new_bin


def process_willow_evolveduk() -> dict[str, Any]:
    src = DOWNLOADS / "willow.glb"
    out = OUT_DIR / "sf_willow_evolveduk.glb"
    print(f"=== Processing {src.name} -> {out.name} ===")
    gltf, old_bin = parse_glb(src)

    textures = gltf.get("textures", [])
    alpha_imgs: set[int] = set()
    for mat in gltf.get("materials", []):
        mname = (mat.get("name") or "").lower()
        if "branch" in mname or "leaf" in mname or mat.get("alphaMode") == "MASK":
            mat["alphaMode"] = "MASK"
            mat["alphaCutoff"] = 0.25
            mat["doubleSided"] = True
            bc = mat.get("pbrMetallicRoughness", {}).get("baseColorTexture", {})
            if "index" in bc:
                alpha_imgs.add(textures[bc["index"]]["source"])

    # Use 1024px cap first; if final file > 2.2 MB, tighten opaque textures slightly
    new_bin = reencode_embedded_images(gltf, old_bin, alpha_imgs, max_dim=1024, jpeg_quality=84)
    write_glb(gltf, new_bin, out)
    if out.stat().st_size > 2_200_000:
        print("  > 2.2 MB, retrying opaque=768px/q=80 alpha=1024px")
        gltf2, old_bin2 = parse_glb(src)
        for mat in gltf2.get("materials", []):
            if "branch" in (mat.get("name") or "").lower() or mat.get("alphaMode") == "MASK":
                mat["alphaMode"] = "MASK"
                mat["alphaCutoff"] = 0.25
                mat["doubleSided"] = True
        new_bin2 = reencode_embedded_images(gltf2, old_bin2, alpha_imgs, max_dim=1024, jpeg_quality=76)
        write_glb(gltf2, new_bin2, out)

    info = fcm.validate_and_inspect_glb(out)
    info.update({
        "filename": out.name,
        "slug": "willow-422de2372f3d46dfb314a0cd5da512fe",
        "title": "Willow (evolveduk)",
        "source": "Sketchfab",
        "license": "CC-BY 4.0",
        "url": "https://sketchfab.com/3d-models/willow-422de2372f3d46dfb314a0cd5da512fe",
        "size_kb": round(out.stat().st_size / 1024, 1),
    })
    print(f"  DONE {out.name}: tris={info.get('triangles')} size={info['size_kb']} KB")
    return info


def process_willow_leaning() -> dict[str, Any]:
    src = DOWNLOADS / "willow_tree.glb"
    out = OUT_DIR / "sf_willow_leaning.glb"
    print(f"=== Processing & Converting {src.name} -> {out.name} ===")
    gltf, old_bin = parse_glb(src)

    textures = gltf.get("textures", [])
    alpha_imgs: set[int] = set()

    for mat in gltf.get("materials", []):
        mname = (mat.get("name") or "").lower()
        ext = mat.get("extensions", {})
        sg = ext.pop("KHR_materials_pbrSpecularGlossiness", None)
        if not ext:
            mat.pop("extensions", None)

        pbr: dict[str, Any] = mat.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.0

        if sg and "diffuseTexture" in sg:
            pbr["baseColorTexture"] = sg["diffuseTexture"]
        if sg and "diffuseFactor" in sg:
            pbr["baseColorFactor"] = sg["diffuseFactor"]

        if "bark" in mname:
            pbr["roughnessFactor"] = 0.90
            mat["alphaMode"] = "OPAQUE"
            mat["doubleSided"] = True
        else:
            # Geometry-sculpted foliage leaves (opaque RGB edge-bled textures)
            pbr["roughnessFactor"] = 0.85
            mat["alphaMode"] = "OPAQUE"
            mat.pop("alphaCutoff", None)
            mat["doubleSided"] = True

    # Strip dropped KHR_materials_pbrSpecularGlossiness extension declarations
    for list_key in ("extensionsUsed", "extensionsRequired"):
        if list_key in gltf:
            filtered = [e for e in gltf[list_key] if e != "KHR_materials_pbrSpecularGlossiness"]
            if filtered:
                gltf[list_key] = filtered
            else:
                gltf.pop(list_key, None)

    new_bin = reencode_embedded_images(gltf, old_bin, alpha_imgs, max_dim=1024, jpeg_quality=82)
    write_glb(gltf, new_bin, out)

    info = fcm.validate_and_inspect_glb(out)
    info.update({
        "filename": out.name,
        "slug": "willow-tree-7bd70b487fae4f3eb70d4e69394e97b4",
        "title": "Willow Tree (vervoortward)",
        "source": "Sketchfab",
        "license": "CC-BY 4.0",
        "url": "https://sketchfab.com/3d-models/willow-tree-7bd70b487fae4f3eb70d4e69394e97b4",
        "size_kb": round(out.stat().st_size / 1024, 1),
    })
    print(f"  DONE {out.name}: tris={info.get('triangles')} size={info['size_kb']} KB")
    return info


def main() -> int:
    results = [
        process_willow_evolveduk(),
        process_willow_leaning(),
    ]

    print("=== Fetching lightweight Poly Haven CC0 shrubs ===")
    for fname, slug in (("ph_shrub_03.glb", "shrub_03"), ("ph_shrub_04.glb", "shrub_04")):
        info = fcm.fetch_polyhaven_glb(fname, slug, max_dim=512, jpeg_quality=80, force=False)
        info["filename"] = fname
        info["license"] = "CC0 1.0"
        info["size_kb"] = round((OUT_DIR / fname).stat().st_size / 1024, 1)
        print(f"  DONE {fname}: tris={info.get('triangles')} size={info['size_kb']} KB")
        results.append(info)

    # Merge into existing _v10_manifest.json without duplicating filenames
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {"models": []}
    existing = [m for m in manifest.get("models", []) if m.get("filename") not in {r["filename"] for r in results}]
    manifest["models"] = existing + results
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Updated manifest: {MANIFEST_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
