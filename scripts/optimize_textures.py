"""Convert public/textures/*.png to WebP with tuned quality per map type.

- Normal maps (*_normal.png) and height/bump maps (lunar_bump.png): quality=92, method=6
- Albedo, roughness, and AO maps (*_albedo.png, *_roughness.png, *_ao.png): quality=86, method=6
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image


TEXTURES_DIR = Path(__file__).resolve().parent.parent / "public" / "textures"


def quality_for_file(path: Path) -> int:
    name = path.name.lower()
    if name.endswith("_normal.png") or name == "lunar_bump.png":
        return 92
    return 86


def convert_textures(delete_sources: bool = False) -> int:
    png_files = sorted(TEXTURES_DIR.glob("*.png"))
    if not png_files:
        print(f"No PNG files found in {TEXTURES_DIR}", file=sys.stderr)
        return 1

    total_before = 0
    total_after = 0
    converted: list[tuple[Path, Path]] = []

    print(f"Converting {len(png_files)} PNG textures in {TEXTURES_DIR}...")
    for src in png_files:
        dst = src.with_suffix(".webp")
        quality = quality_for_file(src)
        before_bytes = src.stat().st_size

        with Image.open(src) as img:
            # Ensure a Pillow WebP-compatible mode while preserving grayscale / RGB / RGBA.
            if img.mode not in ("RGB", "RGBA", "L", "LA"):
                img = img.convert("RGBA" if "A" in img.getbands() else "RGB")
            img.save(dst, format="WEBP", quality=quality, method=6)

        if not dst.exists() or dst.stat().st_size == 0:
            raise RuntimeError(f"Failed to produce non-empty WebP output: {dst}")

        after_bytes = dst.stat().st_size
        total_before += before_bytes
        total_after += after_bytes
        converted.append((src, dst))

        ratio = (after_bytes / before_bytes * 100.0) if before_bytes else 0.0
        print(
            f"  {src.name:<28} q={quality}  "
            f"{before_bytes / 1024:8.1f} KB -> {after_bytes / 1024:7.1f} KB ({ratio:4.1f}%)"
        )

    before_mb = total_before / (1024 * 1024)
    after_mb = total_after / (1024 * 1024)
    saved_pct = (1.0 - (total_after / total_before)) * 100.0 if total_before else 0.0
    print(f"\nTotal: {before_mb:.2f} MB -> {after_mb:.2f} MB (saved {saved_pct:.1f}%)")

    if delete_sources:
        for src, dst in converted:
            if dst.exists() and dst.stat().st_size > 0:
                src.unlink()
        print(f"Deleted {len(converted)} original PNG files after verifying WebP outputs.")

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--delete-png",
        action="store_true",
        help="Delete source PNG files after verifying each WebP output exists and is non-empty.",
    )
    args = parser.parse_args()
    return convert_textures(delete_sources=args.delete_png)


if __name__ == "__main__":
    raise SystemExit(main())
